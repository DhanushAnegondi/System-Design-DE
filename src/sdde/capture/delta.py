"""Capture a real delta-rs orders table and fold its versions into sdde.trace/1.

One edit is made to what delta-rs wrote: the table's absolute path
(commitInfo.operationParameters.location of version 0) becomes `warehouse/`, as in the Iceberg
capture. Every other byte of every log file is the engine's. File names, ids and clock values are
delta-rs's own and differ from run to run. So do Parquet sizes, by a few bytes: delta-rs writes
merge output rows in a different order each time. Versions, actions and row counts do not.
"""

import copy
import hashlib
import json
import shutil
from collections.abc import Callable
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path
from typing import Any, TypedDict, cast
from urllib.parse import unquote, urlparse

from deltalake import DeltaTable, write_deltalake

from sdde.capture import iceberg, readable
from sdde.trace.build import apply, row_changes, sort_rows, trace_value
from sdde.trace.model import (
    Diff,
    FileChange,
    FileOp,
    PointerMove,
    Row,
    State,
    Step,
    Trace,
    parse_trace,
)

ROOT = Path(__file__).resolve().parents[3]


class DataFile(TypedDict):
    """What the log's add action says about one data file."""

    bytes: int
    records: int


def dump(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))


# id, phase, title, card; one per entry of `actions` in capture().
STEPS = {
    "create": ("create", "create", "Create the table", "delta--action-metadata"),
    "load_0001": ("load-0001", "append", "Append load_0001", "delta--action-add-remove"),
    "load_0002": ("load-0002", "merge", "Merge load_0002", "delta--action-remove-tombstone"),
    "load_0003": ("load-0003", "merge", "Merge load_0003", "delta--mvcc-keeps-multiple-copies"),
    "read": ("read", "read", "Read one day", "delta--snapshot-serial-history"),
    "time_travel": (
        "time-travel",
        "read",
        "Time travel to version 1",
        "delta--time-travel-version-and-timestamp",
    ),
    "backfill": ("backfill", "overwrite", "Overwrite one day", "delta--mvcc-keeps-multiple-copies"),
}
PHASES = {
    "create": "Create",
    "append": "Append",
    "merge": "Merge",
    "read": "Read",
    "overwrite": "Overwrite",
}


def _records(changes: list[FileChange], op: FileOp) -> int:
    """Rows of the data files the changes `op`; only data files carry a record count."""
    return sum(c.get("records", 0) for c in changes if c["kind"] == "data" and c["op"] == op)


def caption(
    name: str,
    version: str,
    rows_read: int,
    changes: list[FileChange],
    metrics: dict[str, Any],
) -> str:
    """What the step did, with the numbers of this run's own log."""
    added = _records(changes, "write")
    gone = _records(changes, "unreference")
    if name == "create":
        return (
            "delta-rs writes version 0: one log file with commitInfo, protocol and metaData. "
            "No data file yet."
        )
    if name == "load_0001":
        return f"An append. Version {version} adds one data file of {added} rows."
    if name == "read":
        return (
            f"The whole version {version} snapshot is read, then filtered to 2026-11-24 in Python: "
            f"{rows_read} rows. Nothing is written."
        )
    if name == "time_travel":
        return f"Version 1 is loaded again: {rows_read} rows. Nothing is written."
    if name == "backfill":
        return (
            f"An overwrite of 2026-11-23 by predicate. Version {version} removes the file of "
            f"{gone} rows and adds one of {added}: {metrics['num_added_rows']} corrected rows, "
            f"{added - metrics['num_added_rows']} kept."
        )
    return (
        f"Merge of {metrics['num_source_rows']} source rows: "
        f"{metrics['num_target_rows_updated']} updated, "
        f"{metrics['num_target_rows_inserted']} inserted, "
        f"{metrics['num_target_rows_copied']} copied unchanged. "
        f"Version {version} adds a file of {added} rows and removes the file of {gone}."
    )


def log_changes(
    logs: list[Path], writer: readable.Writer, dest: Path, files: dict[str, DataFile]
) -> tuple[list[FileChange], dict[str, Any]]:
    """Changes the new log files make: the log, then the data files its actions add and remove."""
    changes: list[FileChange] = []
    metrics: dict[str, Any] = {}
    for log in logs:
        # read_bytes keeps the engine's line ends.
        writer.text(log, log.read_bytes().decode("utf-8"))
        actions = [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()]
        dump(dest / "commits" / log.name, actions)
        changes.append(
            {
                "op": "write",
                "path": f"delta-warehouse/_delta_log/{log.name}",
                "kind": "metadata",
                "bytes": log.stat().st_size,
                "view": f"captured/delta/commits/{log.name}",
            }
        )
        for action in actions:
            metrics = action.get("commitInfo", {}).get("operationMetrics", metrics)
            if "add" in action:
                add = action["add"]
                path = "delta-warehouse/" + unquote(add["path"])
                files[path] = {
                    "bytes": add["size"],
                    "records": json.loads(add["stats"])["numRecords"],
                }
                changes.append({"op": "write", "path": path, "kind": "data", **files[path]})
            elif "remove" in action:
                path = "delta-warehouse/" + unquote(action["remove"]["path"])
                changes.append({"op": "unreference", "path": path, "kind": "data", **files[path]})
    return changes, metrics


def validate_log(log_dir: Path, live_paths: list[str]) -> None:
    """Replay actual add/remove actions and reject a disagreement with the engine."""
    active: set[str] = set()
    for log in sorted(log_dir.glob("*.json")):
        for line in log.read_text(encoding="utf-8").splitlines():
            action = json.loads(line)
            if "add" in action:
                active.add(unquote(action["add"]["path"]))
            if "remove" in action:
                active.discard(unquote(action["remove"]["path"]))
    if active != set(live_paths):
        raise ValueError("Delta log actions disagree with the live files")


def _table_rows(table: DeltaTable) -> list[dict[str, Any]]:
    # pyarrow ships no type stubs, so the Arrow table is reached through Any.
    return cast(Any, table).to_pyarrow_table().to_pylist()


def _trace_rows(rows: list[dict[str, Any]]) -> list[Row]:
    return sort_rows([{k: trace_value(v) for k, v in row.items()} for row in rows])


# The Delta replay shows its log, not the counting rule: its table has no `counted`
# column, and its backfill writes only the orders that count, as its page describes.
SCHEMA: Any = iceberg.arrow_schema(without=("counted",))


def _rows(rows: list[iceberg.Row]) -> list[iceberg.Row]:
    return [{k: v for k, v in r.items() if k != "counted"} for r in rows if r.get("counted", True)]


def _arrow(rows: list[iceberg.Row]) -> Any:
    return iceberg.arrow_table(rows, without=("counted",))


def capture(inputs: iceberg.Inputs, out: Path) -> int:
    table_path, dest = out / "delta-warehouse", out / "delta"
    for path in (table_path, dest):
        if path.exists():
            shutil.rmtree(path)
    dest.mkdir(parents=True)
    table = DeltaTable.create(str(table_path.resolve()), SCHEMA)
    writer = readable.Writer(table_path.resolve())
    seen_logs: set[str] = set()
    data_files: dict[str, DataFile] = {}
    first, second, third = (_rows(iceberg.with_lineage(i, inputs.loads[i])) for i in iceberg.LOADS)
    corrected_day1 = _rows(inputs.corrected_day1)
    state: State = {"files": {}, "pointers": {}, "rows": {}}
    initial = copy.deepcopy(state)
    steps: list[Step] = []
    previous_version: str | None = None
    model: dict[str, iceberg.Row] = {}

    def merge(rows: list[iceberg.Row]) -> None:
        current = {r["order_id"]: r["updated_at"] for r in _table_rows(table)}
        latest = {r["order_id"]: r for r in sorted(rows, key=lambda r: r["updated_at"])}
        newer = [
            r for key, r in latest.items() if key not in current or r["updated_at"] > current[key]
        ]
        (
            table.merge(
                _arrow(newer),
                "t.order_id = s.order_id",
                source_alias="s",
                target_alias="t",
            )
            .when_matched_update_all()
            .when_not_matched_insert_all()
            .execute()
        )

    actions: list[tuple[str, Callable[[], None]]] = [
        ("create", lambda: None),
        ("load_0001", lambda: write_deltalake(table, _arrow(first), mode="append")),
        ("load_0002", lambda: merge(second)),
        ("load_0003", lambda: merge(third)),
        ("read", lambda: None),
        ("time_travel", lambda: None),
        (
            "backfill",
            lambda: write_deltalake(
                table,
                _arrow(corrected_day1),
                mode="overwrite",
                predicate=(
                    "placed_at >= '2026-11-23T00:00:00Z' AND placed_at < '2026-11-24T00:00:00Z'"
                ),
            ),
        ),
    ]
    for index, (name, action) in enumerate(actions, 1):
        action()
        table.update_incremental()
        if name == "load_0001":
            model = {r["order_id"]: r for r in first}
        elif name in ("load_0002", "load_0003"):
            for row in sorted(
                second if name == "load_0002" else third, key=lambda r: r["updated_at"]
            ):
                old = model.get(row["order_id"])
                if old is None or row["updated_at"] > old["updated_at"]:
                    model[row["order_id"]] = row
        elif name == "backfill":
            model = {
                k: r for k, r in model.items() if not iceberg.DAY1 <= r["placed_at"] < iceberg.DAY2
            }
            model.update({r["order_id"]: r for r in corrected_day1})
        folder = dest / f"step_{index:02d}_{name}"
        (folder / "log").mkdir(parents=True)
        new = [
            p for p in sorted((table_path / "_delta_log").glob("*.json")) if p.name not in seen_logs
        ]
        seen_logs |= {p.name for p in new}
        changes, metrics = log_changes(new, writer, dest, data_files)
        for log in sorted((table_path / "_delta_log").glob("*.json")):
            shutil.copyfile(log, folder / "log" / log.name)
        disk = sorted(p for p in table_path.rglob("*.parquet") if p.is_file())
        listing = [
            {"path": p.relative_to(table_path).as_posix(), "bytes": p.stat().st_size} for p in disk
        ]
        dump(folder / "files.json", listing)
        live = sorted(table.file_uris())
        live_relative = sorted(
            Path(unquote(urlparse(uri).path).lstrip("/") if uri.startswith("file:") else uri)
            .relative_to(table_path.resolve())
            .as_posix()
            for uri in live
        )
        validate_log(folder / "log", live_relative)
        live_paths = ["delta-warehouse/" + p for p in live_relative]
        rows = _trace_rows(_table_rows(table))
        expected = _trace_rows(list(model.values()))
        if rows != expected:
            raise ValueError(f"{name}: engine rows disagree with expected orders")
        shown = rows
        expected_shown = expected
        if name == "read":
            shown = [r for r in rows if str(r["placed_at"]).startswith("2026-11-24")]
            expected_shown = [r for r in expected if str(r["placed_at"]).startswith("2026-11-24")]
        elif name == "time_travel":
            old = DeltaTable(str(table_path.resolve()), version=1)
            shown = _trace_rows(_table_rows(old))
            expected_shown = _trace_rows(first)
        if shown != expected_shown:
            raise ValueError(f"{name}: read differs from expected orders")
        dump(
            folder / "read.json",
            {"version": 1 if name == "time_travel" else table.version(), "rows": shown},
        )
        current_version = str(table.version())
        pointers: list[PointerMove] = (
            []
            if previous_version == current_version
            else [{"name": "version:db.orders", "from": previous_version, "to": current_version}]
        )
        previous_version = current_version
        diff: Diff = {
            "files": changes,
            "pointers": pointers,
            "rows": row_changes("db.orders", state["rows"].get("db.orders", []), rows),
        }
        apply(state, diff)
        step_id, phase, title, card = STEPS[name]
        steps.append(
            {
                "id": step_id,
                "index": index - 1,
                "phase": phase,
                "title": title,
                "caption": caption(name, current_version, len(shown), changes, metrics),
                "cards": [card],
                "view": f"captured/delta/{folder.name}/read.json",
                "live": live_paths,
                "diff": diff,
                "checks": [
                    {
                        "name": "rows",
                        "expected": len(expected_shown),
                        "actual": len(shown),
                        "pass": True,
                    }
                ],
            }
        )
    hashes = {
        f"data/orders/captured/extract/{i}.csv": hashlib.sha256(
            inputs.loads[i].path.read_bytes()
        ).hexdigest()
        for i in iceberg.LOADS
    }
    hashes["data/orders/captured/source/after_load_0003.csv"] = hashlib.sha256(
        inputs.sources["load_0003"].read_bytes()
    ).hexdigest()
    trace: Trace = {
        "schema": "sdde.trace/1",
        "id": "delta-transaction-log",
        "case": "orders",
        "title": "Delta transaction log",
        "engine": [{"name": "deltalake", "version": version("deltalake")}],
        "captured": {
            "at": datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "script": "scripts/capture_delta.py",
            "command": "make capture-delta",
            "inputs": list(hashes),
            "sha256": hashes,
        },
        "phases": [{"id": k, "label": v} for k, v in PHASES.items()],
        "initial": initial,
        "steps": steps,
        "final": state,
    }
    parse_trace(trace)
    dump(out / "traces" / "delta-transaction-log.json", trace)
    return len(list(dest.rglob("*")))
