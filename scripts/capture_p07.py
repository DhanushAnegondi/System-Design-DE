"""P07 overwrite a partition or a table: PyIceberg with a local SQLite catalog, and delta-rs.

Run as `uv run python scripts/capture_patterns.py p07` (add `--mutate` to widen the day filter
to `day >= D` and write results/batch4/mutant-p07.json).
Writes data/patterns/p07/captured/capture.json.
No Docker; tables are rebuilt under .cache/p07.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

import json
import shutil
import sqlite3
from collections import Counter
from collections.abc import Callable
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import deltalake
import pyiceberg
from pyiceberg.catalog.sql import SqlCatalog
from pyiceberg.expressions import GreaterThanOrEqual
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.table import Table
from pyiceberg.transforms import IdentityTransform

from sdde import overwrite as ow
from sdde.capture.iceberg import open_catalog

ROOT = Path(__file__).resolve().parents[1]
WAREHOUSE = ROOT / ".cache" / "p07"
OUT = ROOT / "data" / "patterns" / "p07" / "captured" / "capture.json"
BY_DAY = PartitionSpec(PartitionField(1, 1000, IdentityTransform(), "day"))
D1, D2, D3 = date(2026, 7, 1), date(2026, 7, 2), date(2026, 7, 3)


def fridge(day: date, sensor: str, readings: int, revision: int = 1) -> ow.Row:
    return {"day": day, "sensor_id": sensor, "readings": readings, "input_revision": revision}


BASE = [
    fridge(D1, "A", 24),
    fridge(D1, "B", 24),
    fridge(D2, "A", 24),
    fridge(D2, "B", 20),
    fridge(D2, "C", 24),
    fridge(D3, "A", 24),
]
ORIGINAL = [r for r in BASE if r["day"] == D2]
CORRECTED = [fridge(D2, "A", 24, 2), fridge(D2, "B", 24, 2)]


def plain_rows(rows: list[ow.Row]) -> list[list[Any]]:
    return sorted(
        [r["day"].isoformat(), r["sensor_id"], r["readings"], r["input_revision"]] for r in rows
    )


class Lab:
    def __init__(self, catalog: SqlCatalog):
        self.catalog, self.made = catalog, 0
        catalog.create_namespace_if_not_exists("db")

    def table(self, rows: list[ow.Row] | None = None) -> Table:
        self.made += 1
        table = self.catalog.create_table(f"db.t{self.made}", ow.SCHEMA, partition_spec=BY_DAY)
        if rows:
            table.append(ow.arrow(rows))
        return table

    def load(self, table: Table) -> Table:
        return self.catalog.load_table(table.name())


def files(table: Table) -> list[str]:
    return sorted(t.file.file_path.rsplit("/", 1)[-1] for t in table.scan().plan_files())


def snapshots(table: Table) -> list[int]:
    return [s.snapshot_id for s in table.metadata.snapshots]


def operations(table: Table, since: list[int]) -> list[str]:
    return [
        s.summary.operation.value
        for s in table.metadata.snapshots
        if s.summary and s.snapshot_id not in since
    ]


def pointer(table: Table) -> str:
    return table.metadata_location.rsplit("/", 1)[-1]


def state(lab: Lab, table: Table) -> dict[str, Any]:
    now = lab.load(table)
    rows = plain_rows(now.scan().to_arrow().to_pylist())
    current = now.current_snapshot()
    return {
        "rows": rows,
        "per_day": dict(sorted(Counter(r[0] for r in rows).items())),
        "total": sum(r[2] for r in rows),
        "files": files(now),
        "snapshot_ops": operations(now, []),
        "snapshot_id": current.snapshot_id if current else None,
        "metadata_files": len(list((WAREHOUSE / "db").glob(f"{now.name()[-1]}/metadata/*.json"))),
        "pointer": pointer(now),
    }


def raised(action: Callable[[], Any]) -> str | None:
    try:
        action()
    except Exception as exc:  # the capture records whatever the engine raises
        return f"{type(exc).__name__}: {str(exc).splitlines()[0]}"
    return None


def practice(lab: Lab) -> dict[str, Any]:
    new = ow.arrow(CORRECTED)
    writes: dict[str, Callable[[Table], Any]] = {
        "append": lambda t: t.append(new),
        "filter": lambda t: t.overwrite(new, overwrite_filter=ow.day_filter(D2)),
        "dynamic": lambda t: t.dynamic_partition_overwrite(new),
        "table_overwrite": lambda t: t.overwrite(new),
    }
    out = {"before": state(lab, lab.table(BASE))}
    for name, write in writes.items():
        table = lab.table(BASE)
        write(table)
        out[name] = state(lab, table)
    return out


def empty(lab: Lab) -> dict[str, Any]:
    """From the result of the filter overwrite: 07-03 is invalid and its input is empty."""
    nothing = ow.arrow([])
    writes: dict[str, Callable[[Table], Any]] = {
        "dynamic": lambda t: t.dynamic_partition_overwrite(nothing),
        "filter": lambda t: t.overwrite(nothing, overwrite_filter=ow.day_filter(D3)),
        "delete": lambda t: t.delete(ow.day_filter(D3)),
    }
    out: dict[str, Any] = {}
    for name, write in writes.items():
        table = lab.table(BASE)
        table.overwrite(ow.arrow(CORRECTED), overwrite_filter=ow.day_filter(D2))
        before = state(lab, table)
        error = raised(lambda write=write, table=table: write(table))
        out[name] = {"before": before, "raised": error, "after": state(lab, table)}
    return out


def repeats(lab: Lab) -> dict[str, Any]:
    appended = lab.table()
    for _ in range(2):
        appended.append(ow.arrow(CORRECTED))
    table, twice = lab.table(), []
    for _ in range(2):
        table.overwrite(ow.arrow(CORRECTED), overwrite_filter=ow.day_filter(D2))
        twice.append(state(lab, table))
    return {"append_twice": state(lab, appended), "filter_twice": twice}


def mixed_day(lab: Lab) -> dict[str, Any]:
    mixed = [*CORRECTED, fridge(D1, "A", 99, 2)]
    loose = lab.table(BASE)
    error = raised(lambda: loose.overwrite(ow.arrow(mixed), overwrite_filter=ow.day_filter(D2)))
    guarded = lab.table(BASE)
    result = ow.load_day(guarded, D2, 2, mixed)
    return {
        "unguarded": {"raised": error} | state(lab, loose),
        "guarded": {"result": result} | state(lab, guarded),
    }


def pointer_swap(lab: Lab) -> dict[str, Any]:
    """One overwrite call: the catalog row is watched by a trigger, and an independent catalog
    reads the table after the new metadata file is written and before the row is updated."""
    table = lab.table(BASE)
    old, before_ids = pointer(table), snapshots(table)
    database = WAREHOUSE / "catalog.db"
    with closing(sqlite3.connect(database)) as db, db:
        db.execute("CREATE TABLE pointer_log (old TEXT, new TEXT)")
        db.execute(
            "CREATE TRIGGER pointer_moves AFTER UPDATE OF metadata_location ON iceberg_tables "
            "BEGIN INSERT INTO pointer_log VALUES "
            "(OLD.metadata_location, NEW.metadata_location); END"
        )
    seen: dict[str, Any] = {}
    original = lab.catalog._write_metadata  # pyright: ignore[reportPrivateUsage]

    def paused(*args: Any, **kwargs: Any) -> None:
        original(*args, **kwargs)
        with open_catalog(WAREHOUSE) as reader:
            other = reader.load_table(table.name())
            seen["rows"] = plain_rows(other.scan().to_arrow().to_pylist())
            seen["pointer"] = pointer(other)

    lab.catalog._write_metadata = paused  # type: ignore[method-assign]
    try:
        table.overwrite(ow.arrow(CORRECTED), overwrite_filter=ow.day_filter(D2))
    finally:
        lab.catalog._write_metadata = original  # type: ignore[method-assign]
    with closing(sqlite3.connect(database)) as db:
        updates = db.execute("SELECT count(*) FROM pointer_log").fetchone()[0]
    after = lab.load(table)
    return {
        "old_pointer": old,
        "new_pointer": pointer(after),
        "pointer_updates": updates,
        "pointer_just_before_commit": seen["pointer"],
        "rows_just_before_commit": seen["rows"],
        "rows_after_commit": plain_rows(after.scan().to_arrow().to_pylist()),
        "snapshot_ids_added": [i for i in snapshots(after) if i not in before_ids],
        "snapshot_ops": operations(after, before_ids),
    }


def guard(lab: Lab) -> dict[str, Any]:
    def corrected() -> Table:
        table = lab.table(BASE)
        assert ow.load_day(table, D2, 2, CORRECTED) == "written"
        return table

    def day(table: Table) -> list[list[Any]]:
        return plain_rows(ow.day_rows(lab.load(table), D2))

    loose = corrected()
    loose.overwrite(ow.arrow(ORIGINAL), overwrite_filter=ow.day_filter(D2))
    out: dict[str, Any] = {"older_unguarded": {"rows": day(loose)}}
    changed = [CORRECTED[0], CORRECTED[1] | {"readings": 23}]
    for case, revision, rows in (
        ("older_guarded", 1, ORIGINAL),
        ("same_same", 2, CORRECTED),
        ("same_other", 2, changed),
    ):
        table = corrected()
        ids = snapshots(lab.load(table))
        result = ow.load_day(table, D2, revision, rows)
        added = operations(lab.load(table), ids)
        out[case] = {"result": result, "rows": day(table), "snapshots_added": added}
    table = corrected()
    assert ow.load_day(table, D2, 3, []) == "written"
    after_empty = day(table)
    result = ow.load_day(table, D2, 1, ORIGINAL)
    out["emptied_then_older"] = {"after_empty": after_empty, "result": result, "rows": day(table)}
    return out


class ReplyLost(Exception):
    pass


def failing_commit(lab: Lab, action: Callable[[], Any], commit_first: bool) -> str | None:
    """Run `action` with the catalog commit failing, before or after it is applied."""
    original = lab.catalog.commit_table

    def broken(*args: Any, **kwargs: Any) -> Any:
        if commit_first:
            original(*args, **kwargs)
        raise ReplyLost("injected by the capture")

    lab.catalog.commit_table = broken  # type: ignore[method-assign]
    try:
        return raised(action)
    finally:
        lab.catalog.commit_table = original  # type: ignore[method-assign]


def crash_before_commit(lab: Lab) -> dict[str, Any]:
    table = lab.table(BASE)
    data = WAREHOUSE / "db" / table.name()[-1]
    old, ids = pointer(table), snapshots(table)
    on_disk = {p.name for p in data.rglob("*.parquet")}
    error = failing_commit(lab, lambda: ow.load_day(table, D2, 2, CORRECTED), commit_first=False)
    assert error and error.startswith("ReplyLost"), error
    new = sorted({p.name for p in data.rglob("*.parquet")} - on_disk)
    after = lab.load(table)
    committed = {
        task.file.file_path.rsplit("/", 1)[-1]
        for snapshot_id in snapshots(after)
        for task in after.scan(snapshot_id=snapshot_id).plan_files()
    }
    return {
        "rows": plain_rows(after.scan().to_arrow().to_pylist()),
        "pointer_unchanged": pointer(after) == old,
        "snapshots_added": operations(after, ids),
        "new_files": new,
        "new_files_in_any_snapshot": sorted(set(new) & committed),
        "files_in_snapshots": len(committed),
    }


def lost_reply(lab: Lab) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for case, revision, rows in (("nonempty", 2, CORRECTED), ("empty", 3, [])):
        table = lab.table(BASE)
        error = failing_commit(
            lab, lambda t=table, v=revision, r=rows: ow.load_day(t, D2, v, r), commit_first=True
        )
        assert error and error.startswith("ReplyLost"), error
        committed = lab.load(table)
        before = (pointer(committed), snapshots(committed), state(lab, table)["rows"])
        retry = ow.load_day(committed, D2, revision, rows)
        after = lab.load(table)
        out[case] = {
            "retry": retry,
            "pointer_moved_on_retry": pointer(after) != before[0],
            "snapshots_added_on_retry": operations(after, before[1]),
            "rows_changed_on_retry": state(lab, table)["rows"] != before[2],
        }
    return out


def pruned(lab: Lab) -> dict[str, Any]:
    days = [date(2026, 6, 1) + timedelta(days=n) for n in range(30)]
    table = lab.table(
        [fridge(d, f"S{s:02d}", 1440 - (n + s) % 7) for n, d in enumerate(days) for s in range(10)]
    )
    every = [t.file.file_path.rsplit("/", 1)[-1] for t in table.scan().plan_files()]
    one = table.scan(row_filter=ow.day_filter(days[1])).plan_files()
    narrow = [t.file.file_path.rsplit("/", 1)[-1] for t in one]
    return {
        "rows": table.scan().to_arrow().num_rows,
        "files_without_filter": len(every),
        "files_with_day_filter": len(narrow),
        "paths_with_day_filter": narrow,
    }


def delta() -> dict[str, Any]:
    path = (WAREHOUSE / "delta").as_posix()
    deltalake.write_deltalake(path, ow.arrow(BASE), partition_by=["day"])

    def rows() -> list[list[Any]]:
        return plain_rows(deltalake.DeltaTable(path).to_pyarrow_table().to_pylist())

    def replace(new: list[ow.Row]) -> None:
        deltalake.write_deltalake(
            path, ow.arrow(new), mode="overwrite", predicate=f"day = '{D2.isoformat()}'"
        )

    out: dict[str, Any] = {"predicate": f"day = '{D2.isoformat()}'", "before": rows()}
    replace(CORRECTED)
    out["once"] = rows()
    replace(CORRECTED)
    out["twice"] = rows()
    error = raised(lambda: replace([*CORRECTED, fridge(D1, "A", 99, 2)]))
    out["mixed_day"] = {"raised": error, "rows": rows()}
    out["operations"] = [h["operation"] for h in deltalake.DeltaTable(path).history()][::-1]
    return out


def estimate() -> dict[str, int]:
    """Assumed inputs: 10,000 sensors, one reading a minute, 20 stored bytes each."""
    day = 10_000 * 24 * 60
    return {
        "readings_a_day": day,
        "megabytes_a_day": day * 20 // 1_000_000,
        "rows_rewritten_30_days": day * 30,
    }


def capture() -> dict[str, Any]:
    shutil.rmtree(WAREHOUSE, ignore_errors=True)
    with open_catalog(WAREHOUSE) as catalog:
        lab = Lab(catalog)
        out: dict[str, Any] = {
            "versions": {"pyiceberg": pyiceberg.__version__, "deltalake": deltalake.__version__},
            "captured_at": datetime.now(UTC).isoformat("T", "seconds"),
            "practice": practice(lab),
            "empty": empty(lab),
        }
        out |= repeats(lab)
        out["mixed_day"] = mixed_day(lab)
        out["pointer_swap"] = pointer_swap(lab)
        out["guard"] = guard(lab)
        out["crash_before_commit"] = crash_before_commit(lab)
        out["lost_reply"] = lost_reply(lab)
        out["pruned"] = pruned(lab)
    return out | {"delta": delta(), "estimate": estimate()}


def main(mutate: bool = False) -> int:
    out = OUT
    if mutate:
        ow.day_filter = lambda day: GreaterThanOrEqual("day", day.isoformat())  # pyright: ignore[reportCallIssue]
        out = ROOT / "results" / "batch4" / "mutant-p07.json"
    result = capture()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
