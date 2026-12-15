"""Build sdde.trace/1 traces from capture folders and captions (docs/plan/07-trace-steps.md).

Every disagreement between the contract, the captions and what the engine left on disk raises.
Paths written into a trace are constants relative to the repo, never the folder that was read.
"""

# pyarrow ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false

import csv
import hashlib
import json
import re
from collections import Counter
from collections.abc import Iterable
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, cast

import pyarrow.parquet as pq
import yaml

from sdde.trace.model import (
    Check,
    Diff,
    FileChange,
    FileKind,
    PointerMove,
    Row,
    RowChange,
    State,
    Step,
    Trace,
    parse_trace,
)

ROOT = Path(__file__).parents[3]
CATALOG_DB = "catalog.db"
KIND_ORDER = ["data", "manifest", "manifest-list", "metadata", "catalog"]
WRITE_KINDS = KIND_ORDER[:3]
UNREFERENCEABLE = set(WRITE_KINDS)


class BuildError(Exception):
    """The contract, the captions and the capture disagree."""


# 07 section 6. One entry per capture folder: (source, mode, phase of each step it yields).
# source is a step folder, or an extract load id for mode "extract".
Entry = tuple[str, str, tuple[str, ...]]
LAYERS = ("data", "manifests", "manifest-list", "metadata", "commit")


def _concept(*tail: Entry) -> list[Entry]:
    return [
        ("step_01_create", "single", ("commit",)),
        ("step_02_load_0001", "layered", ("write", "write", "write", "commit", "commit")),
        ("step_03_load_0002", "single", ("commit",)),
        *tail,
    ]


def _question(*tail: Entry) -> list[Entry]:
    head: list[Entry] = [("step_01_create", "single", ("initial",))]
    for number, folder in ((1, "step_02_load_0001"), (2, "step_03_load_0002"), (3, "")):
        head.append((f"load_000{number}", "extract", ("initial",)))
        if folder:
            head.append((folder, "single", ("initial",)))
    return [*head, *tail]


CONCEPT_PHASES = ["write", "commit", "read", "time-travel", "overwrite", "expire"]
QUESTION_PHASES = ["initial", "rerun", "backfill"]
TIME_TRAVEL: Entry = ("step_07_time_travel", "scan", ("time-travel",))

# trace id -> (variant, title, phase ids, folders)
TRACES: dict[str, tuple[str, str, list[str], list[Entry]]] = {
    "concept-commit": (
        "idempotent",
        "What one commit writes",
        CONCEPT_PHASES,
        _concept(TIME_TRAVEL),
    ),
    "concept-commit-overwrite": (
        "idempotent",
        "What one commit writes, then an overwrite",
        CONCEPT_PHASES,
        _concept(
            ("step_04_load_0003_run1", "paired", ("overwrite", "overwrite")),
            ("step_06_read", "scan", ("read",)),
            TIME_TRAVEL,
            ("step_08_backfill", "single", ("overwrite",)),
            ("step_09_expire", "single", ("expire",)),
        ),
    ),
    "question-loads": (
        "idempotent",
        "Hourly loads merged by order_id",
        QUESTION_PHASES,
        _question(
            ("step_04_load_0003_run1", "paired", ("initial", "initial")),
            ("step_05_load_0003_run2", "single", ("rerun",)),
            ("step_06_read", "scan", ("rerun",)),
            ("step_07_time_travel", "scan", ("rerun",)),
            ("step_08_backfill", "paired", ("backfill", "backfill")),
            ("step_09_expire", "single", ("backfill",)),
        ),
    ),
    "question-naive": (
        "naive",
        "Hourly loads appended",
        QUESTION_PHASES,
        _question(
            ("step_04_load_0003_run1", "single", ("initial",)),
            ("step_05_load_0003_run2", "single", ("rerun",)),
            ("step_06_read", "scan", ("rerun",)),
            ("step_07_backfill", "single", ("backfill",)),
        ),
    ),
}
TABLES = {"idempotent": "db.orders", "naive": "db.orders_naive"}


def folder_id(folder: str) -> str:
    return folder.split("_", 2)[2].replace("_", "-")  # step_04_load_0003_run1 -> load-0003-run1


def step_ids(entry: Entry) -> list[str]:
    source, mode, _ = entry
    if mode == "extract":
        return [f"extract-{source.replace('_', '-')}"]
    name = folder_id(source)
    if mode == "layered":
        return [f"{name}-{layer}" for layer in LAYERS]
    if mode == "paired":
        return [f"{name}-write", f"{name}-commit"]
    return [name]


def _load(path: Path) -> Any:
    return json.loads(path.read_text("utf-8"))


def _kind(path: str) -> FileKind:
    name = path.rsplit("/", 1)[-1]
    if name == CATALOG_DB:
        return "catalog"
    if name.endswith(".metadata.json"):
        return "metadata"
    if re.fullmatch(r"snap-\d+-.*\.avro", name):
        return "manifest-list"
    if re.search(r"-m\d+\.avro$", name):
        return "manifest"
    if "/data/" in path and name.endswith(".parquet"):
        return "data"
    raise BuildError(f"unknown kind of file in tree.json: {path}")


class Capture:
    """The readable capture of one variant, and the parquet files behind it."""

    def __init__(self, captured: Path, variant: str) -> None:
        self.captured = captured
        self.variant = variant
        self.dir = captured / "iceberg" / variant
        self.folders = sorted(p.name for p in self.dir.glob("step_*"))

    def read(self, folder: str, name: str) -> Any:
        return _load(self.dir / folder / f"{name}.json")

    def tree(self, folder: str) -> dict[str, int]:
        return {e["path"]: e["bytes"] for e in self.read(folder, "tree")}

    def view(self, folder: str, name: str) -> str:
        return f"captured/iceberg/{self.variant}/{folder}/{name}"

    def reachable(self, folder: str) -> set[str]:
        """Data files, manifests and manifest lists any snapshot of the folder still reaches."""
        found = {f["path"] for files in self.read(folder, "files").values() for f in files}
        for snapshot in self.read(folder, "manifest-list"):
            found |= {m["manifest_path"] for m in snapshot["manifests"]}
        found |= {s["manifest-list"] for s in self.read(folder, "metadata").get("snapshots", [])}
        return found

    def change(self, folder: str, path: str) -> FileChange:
        """The `write` of `path`, described by the folder that wrote it."""
        kind = _kind(path)
        change = FileChange(op="write", path=path, kind=kind, bytes=self.tree(folder)[path])
        if kind == "data":
            records = {
                f["records"]
                for files in self.read(folder, "files").values()
                for f in files
                if f["path"] == path
            }
            added = {
                str(entry["snapshot_id"])
                for manifest in sorted((self.dir / folder / "manifests").glob("*.json"))
                for entry in _load(manifest)["entries"]
                if entry["file_path"] == path and entry["status"] == "ADDED"
            }
            if len(records) != 1 or len(added) != 1:
                raise BuildError(f"{folder}: {path} has no single record count and ADDED snapshot")
            change["records"], change["snapshot"] = records.pop(), added.pop()
            change["view"] = self.view(folder, "files.json")
        elif kind == "manifest":
            added = {
                str(m["added_snapshot_id"])
                for snapshot in self.read(folder, "manifest-list")
                for m in snapshot["manifests"]
                if m["manifest_path"] == path
            }
            if len(added) != 1:
                raise BuildError(f"{folder}: {path} is in no manifest list")
            change["snapshot"] = added.pop()
            name = path.rsplit("/", 1)[-1].removesuffix(".avro")
            if not (self.dir / folder / "manifests" / f"{name}.json").is_file():
                raise BuildError(f"{folder}: no readable manifest {name}.json")
            change["view"] = self.view(folder, f"manifests/{name}.json")
        elif kind == "manifest-list":
            change["snapshot"] = path.rsplit("/snap-", 1)[1].split("-", 1)[0]
            change["view"] = self.view(folder, "manifest-list.json")
        else:
            change["view"] = self.view(folder, f"{kind}.json")
        return change

    def live(self, folder: str) -> list[str]:
        """Data files the folder's current snapshot lists, sorted; none before the first one."""
        current = self.read(folder, "metadata").get("current-snapshot-id")
        if current is None or current == -1:
            return []
        return sorted(f["path"] for f in self.read(folder, "files")[str(current)])

    def rows(self, folder: str) -> list[Row]:
        """Rows of the data files the folder's current snapshot lists."""
        rows: list[Row] = []
        for path in self.live(folder):
            parquet = pq.ParquetFile(self.captured / path)
            for record in parquet.read().to_pylist():
                rows.append({str(k): trace_value(v) for k, v in record.items()})
        return rows


def trace_value(value: Any) -> str | int | None:
    if isinstance(value, bool):  # the trace schema has no boolean: the `counted` flag reads as text
        return "true" if value else "false"
    if value is None or (isinstance(value, int | str) and not isinstance(value, bool)):
        return value
    if isinstance(value, datetime):
        return value.astimezone(UTC).isoformat().replace("+00:00", "Z")
    if isinstance(value, Decimal):
        return str(value)
    raise BuildError(f"a column of type {type(value).__name__} has no trace form")


def _canonical(row: Row) -> str:
    return json.dumps(row, sort_keys=True)


def sort_rows(rows: Iterable[Row]) -> list[Row]:
    return sorted(rows, key=lambda r: (str(r["order_id"]), _canonical(r)))


def row_changes(table: str, before: list[Row], after: list[Row]) -> list[RowChange]:
    """By order_id when it is unique on both sides, else a multiset diff of inserts and deletes."""

    def change(op: str, row: Row, **sides: Row) -> RowChange:
        return cast(RowChange, {"table": table, "op": op, "key": str(row["order_id"]), **sides})

    old = {str(r["order_id"]): r for r in before}
    new = {str(r["order_id"]): r for r in after}
    changes: list[RowChange] = []
    if len(old) == len(before) and len(new) == len(after):
        for key in sorted(old.keys() | new.keys()):
            if key not in new:
                changes.append(change("delete", old[key], before=old[key]))
            elif key not in old:
                changes.append(change("insert", new[key], after=new[key]))
            elif old[key] != new[key]:
                changes.append(change("update", new[key], before=old[key], after=new[key]))
        return changes
    was = Counter(_canonical(r) for r in before)
    now = Counter(_canonical(r) for r in after)
    for row in sort_rows(json.loads(r) for r in (was - now).elements()):
        changes.append(change("delete", row, before=row))
    for row in sort_rows(json.loads(r) for r in (now - was).elements()):
        changes.append(change("insert", row, after=row))
    return changes


def apply(state: State, diff: Diff) -> None:
    """The fold rule of 07 section 4, on `state` in place."""
    for file in diff["files"]:
        state["files"][file["path"]] = file
    for move in diff["pointers"]:
        held = state["pointers"].get(move["name"])
        if move["from"] != held:
            raise BuildError(f"{move['name']}: capture moves from {move['from']}, held {held}")
        state["pointers"][move["name"]] = move["to"]
    for row in diff["rows"]:
        rows = state["rows"].setdefault(row["table"], [])
        if row["op"] == "insert":
            rows.append(row.get("after", {}))
            continue
        at = rows.index(row.get("before", {}))
        if row["op"] == "delete":
            del rows[at]
        else:
            rows[at] = row.get("after", {})


def _check(name: str, expected: int, actual: int, *, must_hold: bool = True) -> Check:
    if must_hold and expected != actual:
        raise BuildError(f"check {name}: the trace says {expected}, the engine says {actual}")
    return {"name": name, "expected": expected, "actual": actual, "pass": expected == actual}


class Builder:
    def __init__(self, trace_id: str, captured: Path) -> None:
        variant, self.title, self.phase_ids, self.entries = TRACES[trace_id]
        self.trace_id = trace_id
        self.capture = Capture(captured, variant)
        self.table = TABLES[variant]
        self.state: State = {"files": {}, "pointers": {}, "rows": {}}
        self.folder: str | None = None  # last folded capture folder
        self.committed: str | None = None  # last folder that moved the catalog
        self.mains: set[str] = set()  # every value main took
        self.extracts: dict[str, FileChange] = {}
        self.watermark: str | None = None
        self.live: list[str] = []  # data files the snapshot main points to lists
        # (step without captions and index, in contract order)
        self.steps: list[dict[str, Any]] = []

    def emit(self, step_id: str, phase: str, diff: Diff, **extra: Any) -> None:
        try:
            apply(self.state, diff)
        except BuildError as exc:
            raise BuildError(f"{step_id}: {exc}") from exc
        self.steps.append({"id": step_id, "phase": phase, "diff": diff, "live": self.live, **extra})

    def build_steps(self) -> None:
        for entry in self.entries:
            source, mode, _ = entry
            try:
                if mode == "extract":
                    self.extract(entry)
                elif mode == "scan":
                    self.scan(entry)
                else:
                    self.commit(entry)
            except BuildError as exc:
                raise BuildError(f"{source}: {exc}") from exc

    def extract(self, entry: Entry) -> None:
        load, _, (phase,) = entry
        folder = self.capture.captured / "extract"
        meta = _load(folder / f"{load}.meta.json")
        data = folder / f"{load}.csv"
        with data.open(encoding="utf-8", newline="") as handle:
            lines = sum(1 for _ in csv.reader(handle)) - 1
        change = FileChange(
            op="write",
            path=f"extract/{load}.csv",
            kind="extract",
            bytes=data.stat().st_size,
            records=meta["row_count"],
            view=f"captured/extract/{load}.meta.json",
        )
        moves: list[PointerMove] = []
        if meta["watermark_before"] != meta["watermark_after"]:
            moves.append(
                {
                    "name": "watermark",
                    "from": meta["watermark_before"],
                    "to": meta["watermark_after"],
                }
            )
        self.extracts[change["path"]] = change
        self.watermark = meta["watermark_after"]
        if not (ROOT / meta["extract_sql"]).is_file():
            raise BuildError(f"extract_sql {meta['extract_sql']} is not a file in the repo")
        self.emit(
            step_ids(entry)[0],
            phase,
            {"files": [change], "pointers": moves, "rows": []},
            sql={"path": meta["extract_sql"]},
            view=f"data/orders/captured/extract/{load}.csv",
            checks=[_check("extract_rows", meta["row_count"], lines)],
        )

    def scan(self, entry: Entry) -> None:
        folder, _, (phase,) = entry
        assert self.folder is not None
        scan = self.capture.read(folder, "scan")
        snapshot = scan["snapshot_id"]
        known = self.capture.read(self.folder, "metadata").get("snapshots", [])
        if snapshot not in {s["snapshot-id"] for s in known}:
            raise BuildError(f"scan snapshot {snapshot} is not in {self.folder}/metadata.json")
        files = self.capture.read(self.folder, "files")
        checks: list[Check] = []
        if folder_id(folder) == "read":
            found = re.search(r"\d{4}-\d\d-\d\d", scan["filter"] or "")
            if not found:
                raise BuildError(f"read scan filter {scan['filter']!r} names no day")
            day = found.group()
            rows = self.state["rows"].get(self.table, [])
            current = self.capture.read(self.folder, "metadata")["current-snapshot-id"]
            live = [f for f in files[str(current)] if f["partition"]["placed_at_day"] == day]
            matching = sum(str(r["placed_at"]).startswith(day) for r in rows)
            checks.append(_check("scan_rows", matching, scan["row_count"]))
            checks.append(_check("scan_files", len(live), len(scan["planned_files"])))
        else:
            if str(snapshot) not in self.mains:
                raise BuildError(f"time travel to snapshot {snapshot}, which was never current")
            records = sum(f["records"] for f in files[str(snapshot)])
            checks.append(_check("scan_rows", records, scan["row_count"]))
        self.emit(
            step_ids(entry)[0],
            phase,
            {"files": [], "pointers": [], "rows": []},
            view=f"data/orders/{self.capture.view(folder, 'scan.json')}",
            checks=checks,
        )

    def commit(self, entry: Entry) -> None:
        folder, mode, phases = entry
        capture, table = self.capture, self.table
        tree = capture.tree(folder)
        before = capture.tree(self.folder) if self.folder else {}
        catalog = capture.read(folder, "catalog")[0]
        metadata = capture.read(folder, "metadata")
        pointer = f"catalog:{table}"
        moved = catalog["metadata_location"] != self.state["pointers"].get(pointer)
        expire = folder_id(folder) == "expire"

        written = [p for p in tree if p not in before and not p.endswith(f"/{CATALOG_DB}")]
        if moved:  # the SQL catalog rewrites its row, so catalog.db is written again
            written += [p for p in tree if p.endswith(f"/{CATALOG_DB}")]
        files = [capture.change(folder, p) for p in written]

        lost = capture.reachable(self.folder) - capture.reachable(folder) if self.folder else set()
        if expire:
            report = capture.read(folder, "expire")
            if lost != set(report["no_longer_referenced"]):
                differ = sorted(lost ^ set(report["no_longer_referenced"]))
                raise BuildError(f"unreachable files differ from no_longer_referenced: {differ}")
        elif lost:
            raise BuildError(f"files unreferenced outside expire: {sorted(lost)}")
        gone = before.keys() - tree.keys()
        files += [self.dropped("unreference", p) for p in sorted(lost - gone)]
        # shortcut: no capture deletes a file; final would need the deleted entries when one does
        files += [self.dropped("delete", p) for p in sorted(gone)]
        files.sort(key=lambda f: (KIND_ORDER.index(f["kind"]), f["path"]))

        moves: list[PointerMove] = []
        if moved:
            moves.append(
                {
                    "name": pointer,
                    "from": catalog["previous_metadata_location"],
                    "to": catalog["metadata_location"],
                }
            )
        main = _main(metadata)
        if main != self.state["pointers"].get(f"main:{table}"):
            held = self.state["pointers"].get(f"main:{table}")
            moves.append({"name": f"main:{table}", "from": held, "to": main})
        if main:
            self.mains.add(main)

        rows = row_changes(table, self.state["rows"].get(table, []), capture.rows(folder))
        total = len(self.state["rows"].get(table, [])) + sum(
            {"insert": 1, "delete": -1, "update": 0}[r["op"]] for r in rows
        )
        if expire:
            checks = self.expire_checks(folder, len(lost), len(gone))
        else:
            checks = self.load_checks(folder, total, rows)

        parts: list[tuple[list[FileChange], list[PointerMove], list[RowChange]]]
        if mode == "single":
            parts = [(files, moves, rows)]
        elif mode == "paired":
            head = [f for f in files if f["kind"] in WRITE_KINDS and f["op"] == "write"]
            parts = [(head, [], []), ([f for f in files if f not in head], moves, rows)]
        else:  # layered: one step per layer, the pointer last
            parts = [([f for f in files if f["kind"] == k], [], []) for k in KIND_ORDER[:-1]]
            parts.append(([f for f in files if f["kind"] == "catalog"], moves, rows))
        for number, (step_id, part) in enumerate(zip(step_ids(entry), parts, strict=True)):
            diff: Diff = {"files": part[0], "pointers": part[1], "rows": part[2]}
            extra: dict[str, Any] = {}
            if number == len(parts) - 1:  # the part that moves main
                extra = {"checks": checks}
                self.live = capture.live(folder)
            self.emit(step_id, phases[number], diff, **extra)
        self.folder = folder
        if moved:
            self.committed = folder

    def dropped(self, op: str, path: str) -> FileChange:
        if path not in self.state["files"]:
            raise BuildError(f"{op} of {path}, which no earlier step wrote")
        return cast(FileChange, {**self.state["files"][path], "op": op})

    def load_checks(self, folder: str, total: int, rows: list[RowChange]) -> list[Check]:
        verify = self.capture.read(folder, "verify")
        name = folder_id(folder)
        # The engine's totals read only the rows that count; the backfill keeps excluded
        # orders, marked.
        excluded = sum(1 for row in self.capture.rows(folder) if row.get("counted") == "false")
        checks = [
            _check("rows_total", total - excluded, verify["010_totals"][0]["row_count"]),
            _check("duplicate_keys", 0, len(verify["020_duplicate_keys"]), must_hold=False),
            _check("diff_source", 0, len(verify["030_diff_source"]), must_hold=False),
        ]
        if self.capture.variant == "idempotent" and name.startswith("load-"):
            step = self.capture.read(folder, "step")
            ops = Counter(r["op"] for r in rows)
            checks.append(_check("rows_updated", ops["update"], step["rows_updated"]))
            checks.append(_check("rows_inserted", ops["insert"], step["rows_inserted"]))
        if name.startswith("load-0003-run"):
            found = len(verify["050_extract_duplicates"])  # planted_retry is one order
            checks.append(_check("extract_duplicates", 1, found, must_hold=False))
        return checks

    def expire_checks(self, folder: str, unreferenced: int, deleted: int) -> list[Check]:
        assert self.folder is not None
        report = self.capture.read(folder, "expire")
        before, after = (
            {s["snapshot-id"] for s in self.capture.read(f, "metadata")["snapshots"]}
            for f in (self.folder, folder)
        )
        return [
            _check("snapshots_expired", len(before - after), len(report["expired_snapshot_ids"])),
            _check("files_unreferenced", unreferenced, len(report["no_longer_referenced"])),
            _check("files_deleted", deleted, len(report["deleted"])),
        ]

    def final(self) -> State:
        """Built from the last committing folder alone, not from the steps (07 section 4)."""
        assert self.committed is not None
        capture, last = self.capture, self.committed
        reachable = capture.reachable(last)
        files: dict[str, FileChange] = {}
        for path in capture.tree(last):
            if path.endswith(f"/{CATALOG_DB}"):
                wrote = last
            else:
                wrote = next(f for f in capture.folders if path in capture.tree(f))
            change = capture.change(wrote, path)
            if change["kind"] in UNREFERENCEABLE and path not in reachable:
                change["op"] = "unreference"
            files[path] = change
        files.update(self.extracts)
        metadata = capture.read(last, "metadata")
        pointers: dict[str, str | None] = {
            f"catalog:{self.table}": capture.read(last, "catalog")[0]["metadata_location"]
        }
        if main := _main(metadata):
            pointers[f"main:{self.table}"] = main
        if self.watermark:
            pointers["watermark"] = self.watermark
        rows = capture.rows(last)
        return {
            "files": files,
            "pointers": pointers,
            "rows": {self.table: sort_rows(rows)} if rows else {},
        }

    def header(self) -> dict[str, Any]:
        """engine and captured, from what the capture run recorded."""
        assert self.committed is not None
        captured = self.capture.captured
        versions = _load(captured / "iceberg" / "versions.json")
        postgres = _load(captured / "extract" / "load_0001.meta.json")["postgres_version"]
        engine = [{"name": "postgres", "version": postgres.split()[1]}]
        engine += [{"name": name, "version": version} for name, version in versions.items()]
        inputs = sorted(p for d in ("extract", "source") for p in (captured / d).iterdir())
        names = [f"data/orders/captured/{p.relative_to(captured).as_posix()}" for p in inputs]
        updated = self.capture.read(self.committed, "metadata")["last-updated-ms"]
        return {
            "engine": engine,
            "captured": {
                "at": f"{datetime.fromtimestamp(updated // 1000, UTC):%Y-%m-%dT%H:%M:%SZ}",
                "script": "scripts/capture_iceberg.py",
                "command": "make capture",
                "inputs": names,
                "sha256": {
                    name: hashlib.sha256(path.read_bytes()).hexdigest()
                    for name, path in zip(names, inputs, strict=True)
                },
            },
        }


def _main(metadata: dict[str, Any]) -> str | None:
    ref = metadata.get("refs", {}).get("main")
    return None if ref is None else str(ref["snapshot-id"])


def read_captions(
    path: Path, trace_id: str, phase_ids: list[str], steps: list[str]
) -> dict[str, Any]:
    """The captions file of 07 section 7, checked against the step list and the source cards."""
    captions: Any = yaml.safe_load(path.read_text("utf-8"))

    def need(ok: object, problem: str) -> None:
        if not ok:
            raise BuildError(f"{path.name}: {problem}")

    top = {"trace", "phases", "steps"}
    need(isinstance(captions, dict) and set(captions) == top, f"top-level keys must be {top}")
    need(captions["trace"] == trace_id, f"trace: {captions['trace']!r} is not {trace_id!r}")
    phases = captions["phases"]
    need(
        isinstance(phases, list)
        and all(isinstance(p, dict) and set(p) == {"id", "label"} for p in phases)
        and [p["id"] for p in phases] == phase_ids,
        f"phases must be {{id, label}} for exactly {phase_ids}, in that order",
    )
    found = captions["steps"]
    need(isinstance(found, dict), "steps must be a mapping")
    wrong = [f"missing step '{s}'" for s in steps if s not in found]
    wrong += [f"extra step '{s}'" for s in found if s not in steps]
    need(not wrong, "; ".join(wrong))
    for step_id, step in found.items():
        keys = {"title", "caption", "cards"}
        need(isinstance(step, dict) and set(step) == keys, f"{step_id}: keys must be {keys}")
        for key in ("title", "caption"):
            text = step[key]
            need(
                isinstance(text, str) and text.strip() and "\n" not in text.strip(),
                f"{step_id}: {key} must be one non-empty line",
            )
        cards = step["cards"]
        need(isinstance(cards, list) and cards, f"{step_id}: cards must be a non-empty list")
        for card in cards:
            tool, _, slug = str(card).partition("--")
            need(
                slug and (ROOT / "content" / "sources" / tool / f"{slug}.md").is_file(),
                f"{step_id}: card {card!r} resolves to no file in content/sources",
            )
    return captions


def build_trace(trace_id: str, captured: Path, captions_dir: Path) -> Trace:
    builder = Builder(trace_id, captured)
    wanted = [step_id for entry in builder.entries for step_id in step_ids(entry)]
    captions = read_captions(captions_dir / f"{trace_id}.yaml", trace_id, builder.phase_ids, wanted)
    builder.build_steps()

    final = builder.final()
    folded = builder.state
    rows = {table: sort_rows(r) for table, r in folded["rows"].items() if r}
    differs = [
        name
        for name, same in (
            ("files", folded["files"] == final["files"]),
            ("pointers", folded["pointers"] == final["pointers"]),
            ("rows", rows == final["rows"]),
        )
        if not same
    ]
    if differs:
        raise BuildError(f"fold(initial, steps) != final: {', '.join(differs)} differ")

    steps: list[Step] = []
    for index, step in enumerate(builder.steps):
        text = captions["steps"][step["id"]]
        steps.append(
            cast(
                Step,
                {
                    "id": step["id"],
                    "index": index,
                    "phase": step["phase"],
                    **text,
                    **{k: v for k, v in step.items() if k not in ("id", "phase")},
                },
            )
        )
    return parse_trace(
        {
            "schema": "sdde.trace/1",
            "id": trace_id,
            "case": "orders",
            "title": builder.title,
            **builder.header(),
            "phases": captions["phases"],
            "initial": {"files": {}, "pointers": {}, "rows": {}},
            "steps": steps,
            "final": final,
        }
    )
