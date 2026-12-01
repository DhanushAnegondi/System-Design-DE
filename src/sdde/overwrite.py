"""P07: replace one day of `fridge_daily` in an Iceberg table, behind two guards. One loader.

The day and the input revision are explicit arguments, so an empty correction still names them.
Limit: an emptied day has no row to carry the revision, so a later older input is accepted.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

from datetime import date
from typing import Any

import pyarrow as pa
from pyiceberg.expressions import BooleanExpression, EqualTo
from pyiceberg.schema import Schema
from pyiceberg.table import Table
from pyiceberg.types import DateType, LongType, NestedField, StringType

SCHEMA = Schema(
    NestedField(1, "day", DateType()),
    NestedField(2, "sensor_id", StringType()),
    NestedField(3, "readings", LongType()),
    NestedField(4, "input_revision", LongType()),
)

Row = dict[str, Any]


def arrow(rows: list[Row]) -> pa.Table:
    return pa.Table.from_pylist(rows, schema=SCHEMA.as_arrow())


def day_filter(day: date) -> BooleanExpression:
    return EqualTo("day", day.isoformat())  # pyright: ignore[reportCallIssue]


def day_rows(table: Table, day: date) -> list[Row]:
    return table.scan(row_filter=day_filter(day)).to_arrow().to_pylist()


def _content(rows: list[Row]) -> list[tuple[Any, ...]]:
    return sorted(tuple(r[f.name] for f in SCHEMA.fields) for r in rows)


def load_day(table: Table, day: date, revision: int, rows: list[Row]) -> str:
    if any(r["day"] != day or r["input_revision"] != revision for r in rows):
        return "refused_mixed_day"
    table.refresh()
    current = day_rows(table, day)
    if current:
        stored = max(r["input_revision"] for r in current)
        if revision < stored:
            return "refused_stale"
        if revision == stored:
            return "unchanged" if _content(current) == _content(rows) else "refused_conflict"
    table.overwrite(arrow(rows), overwrite_filter=day_filter(day))
    return "written"
