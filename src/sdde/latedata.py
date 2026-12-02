"""P06: late sensor readings into published days of Iceberg tables. One writer.

`readings_raw` and the daily table are two separate commits. A reading id already stored with the
same content is skipped; the same id with other content rejects the whole batch.
Limit: no updated or deleted readings.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

from datetime import date, timedelta
from typing import Any

import pyarrow as pa
from pyiceberg.catalog import Catalog
from pyiceberg.expressions import In
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.schema import Schema
from pyiceberg.table import Table
from pyiceberg.transforms import IdentityTransform
from pyiceberg.types import DateType, DoubleType, LongType, NestedField, StringType

RAW = Schema(
    NestedField(1, "reading_id", StringType()),
    NestedField(2, "sensor_id", StringType()),
    NestedField(3, "event_day", DateType()),
    NestedField(4, "temp", DoubleType()),
    NestedField(5, "arrived_in_batch", StringType()),
)
DAILY = Schema(
    NestedField(1, "event_day", DateType()),
    NestedField(2, "readings", LongType()),
    NestedField(3, "max_temp", DoubleType()),
)
REVISIONS = Schema(
    NestedField(1, "event_day", DateType()),
    NestedField(2, "revision", LongType()),
    NestedField(3, "readings", LongType()),
    NestedField(4, "max_temp", DoubleType()),
)
RULES = ("drop", "lookback", "reopen", "revision")

Row = dict[str, Any]


class Rejected(Exception):
    """One reading id with two contents. Nothing was written."""


class Crash(Exception):
    """The job dies after the raw append and before the daily write."""


def by_day(schema: Schema) -> PartitionSpec:
    source = schema.find_field("event_day").field_id
    return PartitionSpec(PartitionField(source, 1000, IdentityTransform(), "event_day"))


def arrow(rows: list[Row], schema: Schema) -> pa.Table:
    return pa.Table.from_pylist(rows, schema=schema.as_arrow())


def rows_of(table: Table) -> list[Row]:
    return table.refresh().scan().to_arrow().to_pylist()


def aggregate(raw: list[Row], days: set[date]) -> list[Row]:
    out: list[Row] = []
    for day in sorted(days):
        temps = [r["temp"] for r in raw if r["event_day"] == day]
        if temps:  # a day with no rows names no partition, so it is left as it was
            out.append({"event_day": day, "readings": len(temps), "max_temp": max(temps)})
    return out


def content(row: Row) -> tuple[Any, ...]:
    return row["sensor_id"], row["event_day"], row["temp"]


class Rule:
    """One late-data rule with its own raw, daily (or revision) and set-aside tables."""

    def __init__(self, catalog: Catalog, name: str, *, days_from: str = "input"):
        self.name = name.split("_")[0]
        self.days_from = days_from
        catalog.create_namespace_if_not_exists("db")

        def table(suffix: str, schema: Schema) -> Table:
            return catalog.create_table(
                f"db.{name}_{suffix}", schema, partition_spec=by_day(schema)
            )

        self.raw = table("readings_raw", RAW)
        self.daily = table("fridge_daily", REVISIONS if self.name == "revision" else DAILY)
        self.set_aside: list[str] = []

    def run(self, batch: str, run_day: date, rows: list[Row], *, crash: bool = False) -> Row:
        stored = {r["reading_id"]: content(r) for r in rows_of(self.raw)}
        unseen: dict[str, Row] = {}
        for row in rows:
            key = row["reading_id"]
            known = stored.get(key) or (content(unseen[key]) if key in unseen else None)
            if known is None:
                unseen[key] = row | {"arrived_in_batch": batch}
            elif known != content(row):
                raise Rejected(f"reading {key} arrived with other content")
        keep = list(unseen.values())
        if self.name == "drop":
            self.set_aside += [r["reading_id"] for r in keep if r["event_day"] != run_day]
            keep = [r for r in keep if r["event_day"] == run_day]
        if keep:
            self.raw.append(arrow(keep, RAW))
        if crash:
            raise Crash
        if self.name == "drop":
            days = {run_day}
        elif self.name == "lookback":
            days = {run_day - timedelta(days=1), run_day}
        else:
            days = {r["event_day"] for r in (rows if self.days_from == "input" else keep)}
        self.publish(days)
        return {
            "appended": [r["reading_id"] for r in keep],
            "days": sorted(d.isoformat() for d in days),
        }

    def publish(self, days: set[date]) -> None:
        if not days:
            return
        found = self.raw.refresh().scan(row_filter=In("event_day", days))  # pyright: ignore[reportCallIssue]
        found = found.to_arrow().to_pylist()
        totals = aggregate(found, days)
        if self.name != "revision":
            self.daily.dynamic_partition_overwrite(arrow(totals, DAILY))
            return
        published = rows_of(self.daily)
        new: list[Row] = []
        for total in totals:
            mine = [r for r in published if r["event_day"] == total["event_day"]]
            last = max(mine, key=lambda r: r["revision"], default=None)
            if last and (last["readings"], last["max_temp"]) == (
                total["readings"],
                total["max_temp"],
            ):
                continue
            new.append(total | {"revision": last["revision"] + 1 if last else 1})
        if new:
            self.daily.append(arrow(new, REVISIONS))
