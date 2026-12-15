"""Load the captured Postgres extracts into Iceberg twice: merged by key, and naively appended.

Every step is a real PyIceberg operation; `sdde.capture.readable` records what it left behind.
Steps and numbers: docs/plan/04-data-and-engines.md section 3.3 and data/orders/DEFECTS.md.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

import csv
import json
import shutil
from collections.abc import Callable, Generator
from contextlib import contextmanager, redirect_stderr, redirect_stdout
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from io import StringIO
from pathlib import Path
from typing import Any

import pyarrow as pa
from pyiceberg.catalog import Catalog
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.expressions import And, BooleanExpression, GreaterThanOrEqual, LessThan
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.schema import Schema
from pyiceberg.table import Table
from pyiceberg.transforms import DayTransform
from pyiceberg.types import (
    BooleanType,
    DecimalType,
    IntegerType,
    NestedField,
    StringType,
    TimestamptzType,
)

from sdde.capture import readable

Row = dict[str, Any]

LOADS = ("load_0001", "load_0002", "load_0003")
TABLES = {"idempotent": "db.orders", "naive": "db.orders_naive"}
# The source columns in CSV order, each with its parser; the target adds two lineage columns.
SOURCE_COLUMNS: dict[str, Callable[[str], Any]] = {
    "order_id": str,
    "customer_id": str,
    "sku": str,
    "quantity": int,
    "unit_price": Decimal,
    "amount": Decimal,
    "currency": str,
    "status": str,
    "placed_at": datetime.fromisoformat,
    "updated_at": datetime.fromisoformat,
}
_TYPES = {
    int: IntegerType(),
    Decimal: DecimalType(10, 2),
    str: StringType(),
    datetime.fromisoformat: TimestamptzType(),
}
SCHEMA = Schema(
    *[
        NestedField(i, name, _TYPES[parse], required=i <= 3)
        for i, (name, parse) in enumerate(SOURCE_COLUMNS.items(), start=1)
    ],
    NestedField(11, "_load_id", StringType(), required=False),
    NestedField(12, "_extracted_at", TimestamptzType(), required=False),
    # Whether the order counts under the rule in force for its day. Excluded orders stay as
    # rows, so a replayed older batch cannot bring one back: the merge would insert a key the
    # table lacked.
    NestedField(13, "counted", BooleanType(), required=False),
)
BY_DAY = PartitionSpec(PartitionField(9, 1000, DayTransform(), "placed_at_day"))
DAY1 = datetime(2026, 11, 23, tzinfo=UTC)
DAY2 = DAY1 + timedelta(days=1)
# DQ-4's new definition: orders cancelled within this long of being placed do not count.
CANCELLED_WITHIN = timedelta(hours=1)
EPOCH = datetime(1970, 1, 1, tzinfo=UTC)


class InputError(Exception):
    """An extract, its meta file or a source snapshot is missing or invalid."""


class CaptureError(Exception):
    """The engine did not do what the next step needs."""


@dataclass(frozen=True, slots=True)
class Load:
    rows: list[Row]
    extracted_at: datetime
    path: Path


@dataclass(frozen=True, slots=True)
class Inputs:
    loads: dict[str, Load]
    sources: dict[str, Path]  # load id -> the source snapshot taken after that load
    corrected_day1: list[Row]


def _read_rows(path: Path) -> list[Row]:
    try:
        with path.open(encoding="utf-8", newline="") as handle:
            lines = csv.reader(handle)
            if next(lines, None) != list(SOURCE_COLUMNS):
                raise InputError(f"{path}: header is not {','.join(SOURCE_COLUMNS)}")
            return [
                {
                    name: parse(value)
                    for (name, parse), value in zip(SOURCE_COLUMNS.items(), line, strict=True)
                }
                for line in lines
            ]
    except (OSError, ValueError, InvalidOperation) as exc:
        raise InputError(f"{path}: {exc!r}") from exc


def read_inputs(captured: Path) -> Inputs:
    loads: dict[str, Load] = {}
    for load_id in LOADS:
        path = captured / "extract" / f"{load_id}.csv"
        meta_path = path.with_suffix(".meta.json")
        rows = _read_rows(path)
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            expected = meta["row_count"]
            extracted_at = datetime.fromisoformat(meta["watermark_after"])
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise InputError(f"{meta_path}: {exc!r}") from exc
        if len(rows) != expected:
            raise InputError(f"{path}: {len(rows)} rows, its meta file says {expected}")
        loads[load_id] = Load(rows, extracted_at, path)
    sources = {load_id: captured / "source" / f"after_{load_id}.csv" for load_id in LOADS}
    snapshots = {load_id: _read_rows(path) for load_id, path in sources.items()}
    last = loads[LOADS[-1]]
    # Every order of the day stays; the corrected rule only clears `counted` on the quick
    # cancellations.
    corrected = [
        {
            **row,
            "_load_id": "backfill",
            "_extracted_at": last.extracted_at,
            "counted": not (
                row["status"] == "cancelled"
                and row["updated_at"] - row["placed_at"] <= CANCELLED_WITHIN
            ),
        }
        for row in snapshots[LOADS[-1]]
        if DAY1 <= row["placed_at"] < DAY2
    ]
    return Inputs(loads, sources, corrected)


def with_lineage(load_id: str, load: Load) -> list[Row]:
    # The hourly loads run under the old rule, which counts every order.
    return [
        {**row, "_load_id": load_id, "_extracted_at": load.extracted_at, "counted": True}
        for row in load.rows
    ]


def arrow_schema(without: tuple[str, ...] = ()) -> Any:
    return pa.schema([f for f in SCHEMA.as_arrow() if f.name not in without])


def arrow_table(rows: list[Row], without: tuple[str, ...] = ()) -> Any:
    return pa.Table.from_pylist(rows, schema=arrow_schema(without))


@contextmanager
def open_catalog(directory: Path) -> Generator[SqlCatalog]:
    """A SQL catalog in `directory/catalog.db` with its tables under the same directory."""
    directory.mkdir(parents=True, exist_ok=True)
    root = directory.resolve().as_posix()
    catalog = SqlCatalog("capture", uri=f"sqlite:///{root}/catalog.db", warehouse=root)
    try:
        yield catalog
    finally:
        catalog.close()  # Windows cannot delete the warehouse while sqlite is open


def create_orders_table(catalog: Catalog, name: str) -> Table:
    catalog.create_namespace_if_not_exists("db")
    return catalog.create_table(name, SCHEMA, partition_spec=BY_DAY)


def merge(table: Table, rows: list[Row]) -> tuple[int, int]:
    """Merge by order_id where the newer updated_at wins; returns (updated, inserted).

    upsert takes no condition of its own, so stale and unchanged rows are dropped before it.
    """
    latest: dict[str, Row] = {}
    for row in sorted(rows, key=lambda r: r["updated_at"]):
        latest[row["order_id"]] = row  # one row per key: upsert rejects duplicates
    # shortcut: reads every key of the target; filter by the batch's keys when it grows.
    stored = table.scan(selected_fields=("order_id", "updated_at")).to_arrow().to_pylist()
    current = {row["order_id"]: row["updated_at"] for row in stored}
    newer = [
        row
        for order_id, row in latest.items()
        if order_id not in current or row["updated_at"] > current[order_id]
    ]
    print(
        f"merge: {len(rows)} rows in, {len(rows) - len(latest)} duplicate keys dropped, "
        f"{len(latest) - len(newer)} not newer than the target"
    )
    if not newer:
        return 0, 0
    result = table.upsert(arrow_table(newer), join_cols=["order_id"])
    print(f"upsert: {result.rows_updated} updated, {result.rows_inserted} inserted")
    return result.rows_updated, result.rows_inserted


def _between(start: datetime) -> BooleanExpression:
    end = start + timedelta(days=1)
    # The predicate classes take positional arguments at runtime; pyright reads pydantic's init.
    return And(
        GreaterThanOrEqual("placed_at", start.isoformat()),  # pyright: ignore[reportCallIssue]
        LessThan("placed_at", end.isoformat()),  # pyright: ignore[reportCallIssue]
    )


def _append(table: Table, rows: list[Row]) -> Row:
    table.append(arrow_table(rows))
    print(f"append: {len(rows)} rows")
    return {"rows_updated": 0, "rows_inserted": len(rows)}


def _merge_record(table: Table, rows: list[Row]) -> Row:
    updated, inserted = merge(table, rows)
    return {"rows_updated": updated, "rows_inserted": inserted}


def _scan_record(table: Table, snapshot_id: int | None, day: datetime | None) -> Row:
    if day is None:
        scan = table.scan(snapshot_id=snapshot_id)
    else:
        scan = table.scan(row_filter=_between(day), snapshot_id=snapshot_id)
    rows = scan.to_arrow().sort_by("order_id").to_pylist()
    planned = sorted(task.file.file_path for task in scan.plan_files())
    print(f"scan: {len(rows)} rows from {len(planned)} planned files")
    return {
        "snapshot_id": snapshot_id or _current_id(table),
        "filter": None if day is None else f"placed_at on {day:%Y-%m-%d}",
        "row_count": len(rows),
        "planned_files": planned,
        "rows": rows,
    }


def _current_id(table: Table) -> int:
    snapshot = table.current_snapshot()
    if snapshot is None:
        raise CaptureError(f"{table.name()} has no snapshot")
    return snapshot.snapshot_id


def _expire(table: Table, keep_from: int, warehouse: Path) -> Row:
    """Expire what is older than `keep_from`; report unreferenced and deleted files apart."""
    kept = table.metadata.snapshot_by_id(keep_from)
    if kept is None:
        raise CaptureError(f"snapshot {keep_from} is gone before expiry")
    ids = [s.snapshot_id for s in table.metadata.snapshots]
    referenced = readable.referenced_files(table)
    on_disk = readable.files_under(warehouse)
    older_than = EPOCH + timedelta(milliseconds=kept.timestamp_ms)
    table.maintenance.expire_snapshots().older_than(older_than).commit()
    table.refresh()
    left = {s.snapshot_id for s in table.metadata.snapshots}
    expired = [i for i in ids if i not in left]
    print(f"expire_snapshots older than {older_than.isoformat()}: {len(expired)} expired")
    return {
        "older_than": older_than.isoformat(),  # milliseconds decide what expires
        "expired_snapshot_ids": expired,
        "no_longer_referenced": sorted(referenced - readable.referenced_files(table)),
        "deleted": sorted(on_disk - readable.files_under(warehouse)),
    }


@dataclass(frozen=True, slots=True)
class Step:
    id: str
    load_id: str | None
    run_no: int | None
    action: Callable[[], Row]
    extra: str | None = None  # name of the extra JSON file the action's result is written to


def _steps(variant: str, table: Table, inputs: Inputs, warehouse: Path) -> list[Step]:
    first, second, third = (with_lineage(i, inputs.loads[i]) for i in LOADS)
    naive = variant == "naive"
    write = _append if naive else _merge_record
    remembered: dict[str, int] = {}

    def initial() -> Row:
        # The first load merges too: a retried append would store every order twice.
        record = write(table, first)
        remembered["load_0001"] = _current_id(table)
        return record

    def first_run_of_third() -> Row:
        before = len(table.metadata.snapshots)
        record = write(table, third)
        table.refresh()
        # Expiry keeps this run's first snapshot and everything after it.
        if len(table.metadata.snapshots) == before:
            raise CaptureError(f"{LOADS[2]} made no snapshot")
        remembered["run1"] = table.metadata.snapshots[before].snapshot_id
        return record

    def backfill() -> Row:
        rows = inputs.corrected_day1
        if naive:
            return _append(table, rows)
        table.overwrite(arrow_table(rows), overwrite_filter=_between(DAY1))
        excluded = sum(not row["counted"] for row in rows)
        print(f"overwrite of {DAY1:%Y-%m-%d}: {len(rows)} rows, {excluded} not counted")
        return {"rows_updated": 0, "rows_inserted": len(rows)}

    steps = [
        Step("create", None, None, lambda: {}),
        Step(LOADS[0], LOADS[0], 1, initial),
        Step(LOADS[1], LOADS[1], 1, lambda: write(table, second)),
        Step("load_0003_run1", LOADS[2], 1, first_run_of_third),
        Step("load_0003_run2", LOADS[2], 2, lambda: write(table, third)),
        Step("read", None, None, lambda: _scan_record(table, None, DAY2), "scan"),
    ]
    if not naive:
        travel = lambda: _scan_record(table, remembered["load_0001"], None)  # noqa: E731
        steps.append(Step("time_travel", None, None, travel, "scan"))
    steps.append(Step("backfill", None, None, backfill))
    if not naive:
        expire = lambda: _expire(table, remembered["run1"], warehouse)  # noqa: E731
        steps.append(Step("expire", None, None, expire, "expire"))
    return steps


def capture(inputs: Inputs, out: Path) -> int:
    """Rebuild `out/warehouse` and `out/iceberg` from empty; returns the files written."""
    warehouse, captures = out / "warehouse", out / "iceberg"
    for directory in (warehouse, captures):
        if directory.exists():
            shutil.rmtree(directory)
        directory.mkdir(parents=True)
    writer = readable.Writer(warehouse.resolve())

    for variant, name in TABLES.items():
        data = warehouse / variant
        with open_catalog(data) as catalog:
            # Made here, recorded by the first step; every later step uses the same handle.
            table = create_orders_table(catalog, name)
            seen: set[int] = set()
            for index, step in enumerate(_steps(variant, table, inputs, data), start=1):
                log = StringIO()
                with redirect_stdout(log), redirect_stderr(log):
                    if step.id == "create":
                        print(f"create_table {name} partitioned by day(placed_at)")
                    record = step.action()
                    table.refresh()
                    new = [s for s in table.metadata.snapshots if s.snapshot_id not in seen]
                    operations = [s.summary.operation.value for s in new if s.summary]
                    print(f"new snapshots: {len(new)} {operations}")
                seen |= {s.snapshot_id for s in new}
                folder = captures / variant / f"step_{index:02d}_{step.id}"
                summary = {
                    "variant": variant,
                    "index": index,
                    "id": step.id,
                    "load_id": step.load_id,
                    "run_no": step.run_no,
                    "extract_rows": len(inputs.loads[step.load_id].rows) if step.load_id else None,
                    "rows_updated": record.get("rows_updated", 0),
                    "rows_inserted": record.get("rows_inserted", 0),
                    "new_snapshot_ids": [s.snapshot_id for s in new],
                    "operations": operations,
                }
                writer.step(folder, table, data, summary, log.getvalue())
                if step.extra:
                    writer.json(folder / f"{step.extra}.json", record)

    writer.root_files(captures, verify(writer, inputs, captures))
    return writer.written


def verify(writer: readable.Writer, inputs: Inputs, captures: Path) -> str:
    """Run sql/verify/ over every step folder under `captures`; returns the Spark version."""
    extracts = {load_id: load.path for load_id, load in inputs.loads.items()}
    return readable.verify(writer, captures, inputs.sources, extracts)


def reverify(inputs: Inputs, out: Path) -> int:
    """Only the Spark checks, over the saved capture in `out`; no table is rewritten."""
    captures = out / "iceberg"
    recorded = json.loads((captures / "versions.json").read_text("utf-8"))
    writer = readable.Writer((out / "warehouse").resolve())
    spark_version = verify(writer, inputs, captures)
    kept = {name: recorded[name] for name in ("python", "pyiceberg", "pyiceberg-core", "pyarrow")}
    writer.json(captures / "versions.json", {**kept, "spark": spark_version})
    return writer.written
