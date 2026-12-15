"""Trace builder (P1-12): real capture plus fixture captions (docs/plan/07-trace-steps.md).

Every expected value is hand-derived from 07 sections 3 to 6, data/orders/DEFECTS.md and the capture
files, never read back from the builder. fold() here is written from 07 section 4 on its own.
"""

# pyarrow ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false

import getpass
import importlib
import json
import re
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from types import ModuleType
from typing import Any

import pyarrow as pa
import pyarrow.parquet as pq
import pytest
import yaml

from sdde.trace.model import parse_trace

ROOT = Path(__file__).parents[2]
CAPTURED = ROOT / "data" / "orders" / "captured"
CAPTIONS = Path(__file__).parent / "fixtures" / "captions"
TRACES = ["concept-commit", "concept-commit-overwrite", "question-loads", "question-naive"]
SHARED = [
    "create",
    "load-0001-data",
    "load-0001-manifests",
    "load-0001-manifest-list",
    "load-0001-metadata",
    "load-0001-commit",
    "load-0002",
]
EXTRACTS = [
    "create",
    "extract-load-0001",
    "load-0001",
    "extract-load-0002",
    "load-0002",
    "extract-load-0003",
]
STEP_IDS = {
    "concept-commit": [*SHARED, "time-travel"],
    "concept-commit-overwrite": [
        *SHARED,
        "load-0003-run1-write",
        "load-0003-run1-commit",
        "read",
        "time-travel",
        "backfill",
        "expire",
    ],
    "question-loads": [
        *EXTRACTS,
        "load-0003-run1-write",
        "load-0003-run1-commit",
        "load-0003-run2",
        "read",
        "time-travel",
        "backfill-write",
        "backfill-commit",
        "expire",
    ],
    "question-naive": [*EXTRACTS, "load-0003-run1", "load-0003-run2", "read", "backfill"],
}
# main:* values in commit order (07 section 4): the last snapshot of each commit.
MAIN = [
    "723826201028350323",
    "6543295971949383311",
    "8956651577357779245",
    "7388883142221595870",
]


def script() -> ModuleType:
    if str(ROOT / "scripts") not in sys.path:
        sys.path.insert(0, str(ROOT / "scripts"))
    return importlib.import_module("build_traces")


@pytest.fixture(scope="module")
def built(tmp_path_factory: pytest.TempPathFactory) -> dict[str, Any]:
    out = tmp_path_factory.mktemp("traces")
    assert script().main(["--captions", str(CAPTIONS), "--out", str(out)]) == 0
    assert sorted(p.name for p in out.iterdir()) == sorted(f"{t}.json" for t in TRACES)
    return {t: json.loads((out / f"{t}.json").read_text("utf-8")) for t in TRACES}


def fold(trace: dict[str, Any]) -> dict[str, Any]:
    state: dict[str, Any] = json.loads(json.dumps(trace["initial"]))
    for step in trace["steps"]:
        for change in step["diff"]["files"]:
            state["files"][change["path"]] = change
        for move in step["diff"]["pointers"]:
            assert move["from"] == state["pointers"].get(move["name"]), (step["id"], move)
            state["pointers"][move["name"]] = move["to"]
        for row in step["diff"]["rows"]:
            rows = state["rows"].setdefault(row["table"], [])
            if row["op"] == "insert":
                rows.append(row["after"])
                continue
            at = rows.index(row["before"])
            if row["op"] == "delete":
                del rows[at]
            else:
                rows[at] = row["after"]
    return state


def ordered(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(rows, key=lambda r: (r["order_id"], json.dumps(r, sort_keys=True)))


def step(trace: dict[str, Any], step_id: str) -> dict[str, Any]:
    return next(s for s in trace["steps"] if s["id"] == step_id)


def kinds(trace: dict[str, Any], step_id: str, op: str = "write") -> list[str]:
    return [c["kind"] for c in step(trace, step_id)["diff"]["files"] if c["op"] == op]


def row_ops(trace: dict[str, Any], step_id: str) -> dict[str, int]:
    ops = [r["op"] for r in step(trace, step_id)["diff"]["rows"]]
    return {op: ops.count(op) for op in sorted(set(ops))}


def checks(trace: dict[str, Any], step_id: str) -> dict[str, tuple[Any, Any, bool]]:
    found = step(trace, step_id).get("checks", [])
    return {c["name"]: (c["expected"], c["actual"], c["pass"]) for c in found}


def pointers(trace: dict[str, Any], step_id: str) -> dict[str, tuple[str | None, str | None]]:
    """name -> (from, to), metadata files cut to their five-digit version."""

    def short(value: str | None) -> str | None:
        if value is None or not value.endswith(".metadata.json"):
            return value
        return value.rsplit("/", 1)[1][:5]

    moves = step(trace, step_id)["diff"]["pointers"]
    return {m["name"]: (short(m["from"]), short(m["to"])) for m in moves}


@pytest.mark.parametrize("name", TRACES)
def test_trace_has_the_contract_steps_and_is_schema_valid(built: dict[str, Any], name: str) -> None:
    trace = built[name]
    parse_trace(trace)
    assert trace["id"] == name
    assert [s["id"] for s in trace["steps"]] == STEP_IDS[name]
    assert [s["index"] for s in trace["steps"]] == list(range(len(STEP_IDS[name])))
    assert trace["initial"] == {"files": {}, "pointers": {}, "rows": {}}
    assert [s["title"] for s in trace["steps"]] == [f"Fixture title of {i}" for i in STEP_IDS[name]]
    assert all(s["cards"] == ["iceberg--files-immutable"] for s in trace["steps"])


def test_phases_follow_the_contract(built: dict[str, Any]) -> None:
    concept = built["concept-commit-overwrite"]
    assert [p["id"] for p in concept["phases"]] == [
        "write",
        "commit",
        "read",
        "time-travel",
        "overwrite",
        "expire",
    ]
    assert [s["phase"] for s in concept["steps"]] == [
        "commit",
        "write",
        "write",
        "write",
        "commit",
        "commit",
        "commit",
        "overwrite",
        "overwrite",
        "read",
        "time-travel",
        "overwrite",
        "expire",
    ]
    assert [s["phase"] for s in built["question-loads"]["steps"]] == (
        ["initial"] * 8 + ["rerun"] * 3 + ["backfill"] * 3
    )
    assert [s["phase"] for s in built["question-naive"]["steps"]] == (
        ["initial"] * 7 + ["rerun"] * 2 + ["backfill"]
    )


@pytest.mark.parametrize("name", TRACES)
def test_fold_of_initial_and_steps_equals_final(built: dict[str, Any], name: str) -> None:
    state, final = fold(built[name]), built[name]["final"]
    assert state["files"] == final["files"]
    assert state["pointers"] == final["pointers"]
    assert {t: ordered(r) for t, r in state["rows"].items()} == final["rows"]


@pytest.mark.parametrize(
    ("name", "table", "total", "orders", "main", "version", "files", "unreferenced"),
    [
        ("concept-commit", "db.orders", 158, 158, MAIN[1], "00002", 17, 0),
        ("concept-commit-overwrite", "db.orders", 160, 160, MAIN[3], "00005", 36, 11),
        # 36 warehouse files and 3 extract CSVs
        ("question-loads", "db.orders", 160, 160, MAIN[3], "00005", 39, 11),
        ("question-naive", "db.orders_naive", 335, 160, "499405378186109706", "00005", 28, 0),
    ],
)
def test_final_state_matches_the_capture(
    built: dict[str, Any],
    name: str,
    table: str,
    total: int,
    orders: int,
    main: str,
    version: str,
    files: int,
    unreferenced: int,
) -> None:
    final = built[name]["final"]
    assert len(final["rows"][table]) == total
    assert len({r["order_id"] for r in final["rows"][table]}) == orders
    assert final["pointers"][f"main:{table}"] == main
    assert final["pointers"][f"catalog:{table}"].rsplit("/", 1)[1].startswith(version)
    assert len(final["files"]) == files
    assert sum(f["op"] == "unreference" for f in final["files"].values()) == unreferenced


def test_create_step(built: dict[str, Any]) -> None:
    trace = built["concept-commit"]
    assert kinds(trace, "create") == ["metadata", "catalog"]
    assert pointers(trace, "create") == {"catalog:db.orders": (None, "00000")}
    assert row_ops(trace, "create") == {}
    assert checks(trace, "create") == {
        "rows_total": (0, 0, True),
        "duplicate_keys": (0, 0, True),
        "diff_source": (0, 0, True),
    }


def test_layered_load_writes_one_layer_per_step(built: dict[str, Any]) -> None:
    trace = built["concept-commit"]
    layers = [kinds(trace, i) for i in SHARED[1:6]]
    assert layers == [["data"], ["manifest"], ["manifest-list"], ["metadata"], ["catalog"]]
    for layer in SHARED[1:5]:
        assert step(trace, layer)["diff"]["pointers"] == []
        assert step(trace, layer)["diff"]["rows"] == []
        assert "checks" not in step(trace, layer)
    folder = "captured/iceberg/idempotent/step_02_load_0001"
    data, manifest, listing, metadata = (step(trace, i)["diff"]["files"][0] for i in SHARED[1:5])
    assert data == {
        "op": "write",
        "path": "warehouse/idempotent/db/orders/data/placed_at_day=2026-11-23/"
        "00000-0-60666c27-fc30-4a04-9cd7-a6872a5af77b.parquet",
        "kind": "data",
        "bytes": 8684,
        "records": 155,
        "snapshot": MAIN[0],
        "view": f"{folder}/files.json",
    }
    assert manifest["snapshot"] == listing["snapshot"] == MAIN[0]
    assert manifest["view"] == f"{folder}/manifests/60666c27-fc30-4a04-9cd7-a6872a5af77b-m0.json"
    assert listing["view"] == f"{folder}/manifest-list.json"
    assert (metadata["bytes"], metadata["view"]) == (2589, f"{folder}/metadata.json")
    commit = step(trace, "load-0001-commit")
    assert commit["diff"]["files"][0]["view"] == f"{folder}/catalog.json"
    assert pointers(trace, "load-0001-commit") == {
        "catalog:db.orders": ("00000", "00001"),
        "main:db.orders": (None, MAIN[0]),
    }
    assert row_ops(trace, "load-0001-commit") == {"insert": 155}
    assert checks(trace, "load-0001-commit") == {
        "rows_total": (155, 155, True),
        "duplicate_keys": (0, 0, True),
        "diff_source": (0, 0, True),
        "rows_updated": (0, 0, True),
        "rows_inserted": (155, 155, True),
    }


def test_single_merge_commit_with_three_snapshots(built: dict[str, Any]) -> None:
    trace = built["concept-commit"]
    written = kinds(trace, "load-0002")
    assert len(written) == 12  # 11 new files and the rewritten catalog.db
    assert written.count("metadata") == written.count("catalog") == 1
    order = ["data", "manifest", "manifest-list", "metadata", "catalog"]
    assert written == sorted(written, key=order.index)
    assert pointers(trace, "load-0002") == {
        "catalog:db.orders": ("00001", "00002"),
        "main:db.orders": (MAIN[0], MAIN[1]),
    }
    assert row_ops(trace, "load-0002") == {"insert": 3, "update": 4}


def test_paired_commit_splits_files_from_the_pointer(built: dict[str, Any]) -> None:
    trace = built["concept-commit-overwrite"]
    write = kinds(trace, "load-0003-run1-write")
    assert [write.count(k) for k in ("data", "manifest", "manifest-list")] == [4, 4, 3]
    assert len(write) == 11
    assert step(trace, "load-0003-run1-write")["diff"]["pointers"] == []
    assert step(trace, "load-0003-run1-write")["diff"]["rows"] == []
    assert "checks" not in step(trace, "load-0003-run1-write")
    assert kinds(trace, "load-0003-run1-commit") == ["metadata", "catalog"]
    assert pointers(trace, "load-0003-run1-commit") == {
        "catalog:db.orders": ("00002", "00003"),
        "main:db.orders": (MAIN[1], MAIN[2]),
    }
    assert row_ops(trace, "load-0003-run1-commit") == {"insert": 2, "update": 5}
    refund = next(
        r for r in step(trace, "load-0003-run1-commit")["diff"]["rows"] if r["key"] == "ord_4821"
    )  # DQ-2: the backdated refund is rescued by the overlap
    assert (refund["before"]["status"], refund["after"]["status"]) == ("paid", "refunded")
    assert refund["after"]["updated_at"] == "2026-11-24T00:53:00Z"
    assert refund["after"]["quantity"] == int(refund["after"]["quantity"])
    assert re.fullmatch(r"\d+\.\d\d", refund["after"]["amount"])
    assert checks(trace, "load-0003-run1-commit")["extract_duplicates"] == (1, 1, True)
    assert checks(trace, "load-0003-run1-commit")["rows_total"] == (160, 160, True)


def test_read_and_time_travel_change_nothing(built: dict[str, Any]) -> None:
    trace = built["concept-commit-overwrite"]
    for step_id, folder in (("read", "step_06_read"), ("time-travel", "step_07_time_travel")):
        assert step(trace, step_id)["diff"] == {"files": [], "pointers": [], "rows": []}
        assert step(trace, step_id)["view"] == (
            f"data/orders/captured/iceberg/idempotent/{folder}/scan.json"
        )
    assert checks(trace, "read") == {"scan_rows": (5, 5, True), "scan_files": (2, 2, True)}
    assert checks(trace, "time-travel") == {"scan_rows": (155, 155, True)}


def test_every_step_lists_the_data_files_main_points_to(built: dict[str, Any]) -> None:
    """By hand from files.json[current-snapshot-id] of step_02 and step_03 (contract section 1)."""
    data = "warehouse/idempotent/db/orders/data/placed_at_day="
    first = f"{data}2026-11-23/00000-0-60666c27-fc30-4a04-9cd7-a6872a5af77b.parquet"
    after_merge = [  # 4 + 151 + 3 = 158 rows; the 60666c27 file was written but is no longer listed
        f"{data}2026-11-23/00000-0-5330ffa7-3e06-4386-b5c8-3d1da9e88963.parquet",
        f"{data}2026-11-23/00000-0-f0a1711e-30b6-46c8-8b45-182e0c86bb0e.parquet",
        f"{data}2026-11-24/00000-0-3adbadcd-3db2-4e4f-99d4-d632d0ddfefb.parquet",
    ]
    live = {s["id"]: s["live"] for s in built["concept-commit-overwrite"]["steps"]}
    assert [live[i] for i in SHARED[:5]] == [[]] * 5  # no snapshot is current before the commit
    assert live["load-0001-commit"] == [first]
    assert live["load-0002"] == after_merge
    assert live["load-0003-run1-write"] == after_merge  # main has not moved yet
    assert len(live["load-0003-run1-commit"]) == 5
    assert live["read"] == live["time-travel"] == live["load-0003-run1-commit"]
    assert len(live["backfill"]) == 3
    assert live["expire"] == live["backfill"]
    assert all("live" in s for trace in built.values() for s in trace["steps"])


def test_rerun_of_the_merge_writes_nothing(built: dict[str, Any]) -> None:
    trace = built["question-loads"]
    assert step(trace, "load-0003-run2")["diff"] == {"files": [], "pointers": [], "rows": []}
    assert checks(trace, "load-0003-run2") == {
        "rows_total": (160, 160, True),
        "duplicate_keys": (0, 0, True),
        "diff_source": (0, 0, True),
        "rows_updated": (0, 0, True),
        "rows_inserted": (0, 0, True),
        "extract_duplicates": (1, 1, True),
    }


def test_extract_steps(built: dict[str, Any]) -> None:
    trace = built["question-loads"]
    marks = [
        (None, "2026-11-24T00:00:00Z"),
        ("2026-11-24T00:00:00Z", "2026-11-24T01:00:00Z"),
        ("2026-11-24T01:00:00Z", "2026-11-24T02:00:00Z"),
    ]
    for number, rows, mark in zip((1, 2, 3), (155, 7, 9), marks, strict=True):
        extract = step(trace, f"extract-load-000{number}")
        assert extract["sql"] == {"path": "sql/source/010_extract_window.sql"}
        assert extract["view"] == f"data/orders/captured/extract/load_000{number}.csv"
        assert extract["diff"]["files"] == [
            {
                "op": "write",
                "path": f"extract/load_000{number}.csv",
                "kind": "extract",
                "bytes": (CAPTURED / f"extract/load_000{number}.csv").stat().st_size,
                "records": rows,
                "view": f"captured/extract/load_000{number}.meta.json",
            }
        ]
        assert pointers(trace, extract["id"]) == {"watermark": mark}
        assert checks(trace, extract["id"]) == {"extract_rows": (rows, rows, True)}
    assert all("sql" not in s for s in trace["steps"] if not s["id"].startswith("extract-"))


def test_backfill_replaces_day_one_and_marks_the_six_cancelled(built: dict[str, Any]) -> None:
    trace = built["question-loads"]
    write = kinds(trace, "backfill-write")
    assert len(write) == 5  # 6 new files less the metadata file
    assert "metadata" not in write and "catalog" not in write
    # Every order of the day is rewritten; the six stay as rows, marked as not counted.
    assert row_ops(trace, "backfill-commit") == {"update": 155}
    rows = step(trace, "backfill-commit")["diff"]["rows"]
    marked = [r["key"] for r in rows if r["after"]["counted"] == "false"]
    assert sorted(marked) == [  # DQ-4
        "ord_4830",
        "ord_4851",
        "ord_4872",
        "ord_4893",
        "ord_4914",
        "ord_4935",
    ]
    assert checks(trace, "backfill-commit")["rows_total"] == (154, 154, True)
    assert pointers(trace, "backfill-commit")["main:db.orders"] == (MAIN[2], MAIN[3])


def test_expire_unreferences_the_files_the_engine_listed(built: dict[str, Any]) -> None:
    trace = built["question-loads"]
    listed = json.loads((CAPTURED / "iceberg/idempotent/step_09_expire/expire.json").read_text())
    changes = step(trace, "expire")["diff"]["files"]
    gone = {c["path"] for c in changes if c["op"] == "unreference"}
    assert gone == set(listed["no_longer_referenced"])
    assert len(gone) == 11
    assert kinds(trace, "expire") == ["metadata", "catalog"]
    assert pointers(trace, "expire") == {"catalog:db.orders": ("00004", "00005")}
    assert checks(trace, "expire") == {
        "snapshots_expired": (4, 4, True),
        "files_unreferenced": (11, 11, True),
        "files_deleted": (0, 0, True),
    }


def test_naive_duplicates_stay_in_the_trace_as_failed_checks(built: dict[str, Any]) -> None:
    trace = built["question-naive"]
    for step_id, inserted, total, duplicate_keys in (
        ("load-0002", 7, 162, 4),
        ("load-0003-run1", 9, 171, 10),
        ("load-0003-run2", 9, 180, 11),
        ("backfill", 155, 329, 158),  # 329 counted of 335 rows; the 6 excluded are appended too
    ):
        assert row_ops(trace, step_id) == {"insert": inserted}
        assert checks(trace, step_id)["rows_total"] == (total, total, True)
        assert checks(trace, step_id)["duplicate_keys"] == (0, duplicate_keys, False)
        assert "rows_updated" not in checks(trace, step_id)
    assert checks(trace, "read")["scan_rows"] == (11, 11, True)
    assert pointers(trace, "create") == {"catalog:db.orders_naive": (None, "00000")}


def test_header_is_real_and_hashes_the_capture_inputs(built: dict[str, Any]) -> None:
    captured = built["question-loads"]["captured"]
    assert captured["script"] == "scripts/capture_iceberg.py"
    assert "data/orders/captured/extract/load_0003.csv" in captured["inputs"]
    assert sorted(captured["sha256"]) == sorted(captured["inputs"])
    assert all(re.fullmatch(r"[0-9a-f]{64}", h) for h in captured["sha256"].values())
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", captured["at"])
    engines = {e["name"]: e["version"] for e in built["question-loads"]["engine"]}
    assert engines["pyiceberg"] == "0.12.0" and engines["postgres"].startswith("19")


@pytest.mark.parametrize("name", TRACES)
def test_no_machine_path_or_user_name_in_any_string(built: dict[str, Any], name: str) -> None:
    text = json.dumps(built[name])
    leaks = [r"[A-Za-z]:[\\/]", r"file:/", r"/home/", r"/Users/", r"System Design"]
    leaks.append(re.escape(getpass.getuser()))
    for leak in leaks:
        assert not re.search(leak, text, re.I), leak


def test_a_second_build_gives_the_same_bytes(tmp_path: Path) -> None:
    for out in ("a", "b"):
        assert script().main(["--captions", str(CAPTIONS), "--out", str(tmp_path / out)]) == 0
    for name in TRACES:
        assert (tmp_path / "a" / f"{name}.json").read_bytes() == (
            tmp_path / "b" / f"{name}.json"
        ).read_bytes()


# --- failures: each exits 1, names the reason and writes no trace ---


Edit = Callable[[Path, Path], None]


def text_edit(base: str, file: str, old: str, new: str) -> Edit:
    def apply(captured: Path, captions: Path) -> None:
        path = (captured if base == "captured" else captions) / file
        text = path.read_text("utf-8")
        assert old in text, old
        path.write_bytes(text.replace(old, new, 1).encode("utf-8"))

    return apply


def json_edit(file: str, change: Callable[[Any], object]) -> Edit:
    def apply(captured: Path, _: Path) -> None:
        data = json.loads((captured / file).read_text("utf-8"))
        change(data)
        (captured / file).write_bytes(json.dumps(data).encode("utf-8"))

    return apply


def capfile(name: str, old: str, new: str) -> Edit:
    return text_edit("captions", f"{name}.yaml", old, new)


def remove_captions(captured: Path, captions: Path) -> None:
    (captions / "question-naive.yaml").unlink()


def remove_capture_folder(captured: Path, captions: Path) -> None:
    shutil.rmtree(captured / "iceberg/naive/step_03_load_0002")


def drop_from_tree(captured: Path, captions: Path) -> None:
    """A file written by load_0001 leaves the tree later: fold keeps it, final does not."""
    first = json.loads((captured / "iceberg/naive/step_02_load_0001/tree.json").read_text("utf-8"))
    written = next(e["path"] for e in first if e["path"].endswith(".parquet"))
    json_edit(
        "iceberg/naive/step_07_backfill/tree.json",
        lambda t: t.remove(next(e for e in t if e["path"] == written)),
    )(captured, captions)


def no_manifest_list_entry(captured: Path, captions: Path) -> None:
    json_edit(
        f"{IDEM}/step_02_load_0001/manifest-list.json",
        lambda m: [snapshot.update(manifests=[]) for snapshot in m],
    )(captured, captions)


def rename_readable_manifest(captured: Path, captions: Path) -> None:
    folder = captured / IDEM / "step_02_load_0001/manifests"
    next(folder.glob("*-m0.json")).rename(folder / "other.json")


def float_column(captured: Path, captions: Path) -> None:
    # A boolean now has a trace form (the `counted` flag), so plant a float instead.
    folder = captured / "warehouse/idempotent/db/orders/data/placed_at_day=2026-11-23"
    path = next(folder.glob("00000-0-60666c27-*.parquet"))
    table = pq.ParquetFile(path).read()
    pq.write_table(table.append_column("ratio", pa.array([0.5] * table.num_rows)), path)


def ghost_snapshot(captured: Path, captions: Path) -> None:
    """The engine and expire.json agree on an unreferenced file that no commit ever wrote."""
    json_edit(
        f"{IDEM}/step_08_backfill/metadata.json",
        lambda m: m["snapshots"].append({"snapshot-id": 1, "manifest-list": "warehouse/ghost"}),
    )(captured, captions)
    json_edit(
        f"{IDEM}/step_09_expire/expire.json",
        lambda e: e["no_longer_referenced"].append("warehouse/ghost"),
    )(captured, captions)


def steps_as_list(captured: Path, captions: Path) -> None:
    path = captions / "concept-commit.yaml"
    data = yaml.safe_load(path.read_text("utf-8")) | {"steps": []}
    path.write_text(yaml.safe_dump(data), "utf-8")


IDEM = "iceberg/idempotent"
CC, CO, QL = "concept-commit", "concept-commit-overwrite", "question-loads"
CREATE = "  create:\n    title: Fixture title of create\n"
FAILURES: dict[str, tuple[Edit, str]] = {
    "captions-file-missing": (remove_captions, "question-naive.yaml"),
    "capture-folder-missing": (remove_capture_folder, "step_03_load_0002"),
    "trace-name": (capfile(CC, "trace: concept-commit", "trace: other"), "trace: 'other'"),
    "top-level-key": (capfile(CC, "phases:", "sql: x\nphases:"), "top-level keys"),
    "phase-missing": (capfile(CC, "  - {id: read, label: Read}\n", ""), "phases"),
    "step-missing": (capfile(CC, "  create:\n", "  created:\n"), "missing step 'create'"),
    "step-extra": (
        capfile(CC, "steps:\n", "steps:\n  read: {title: t, caption: c, cards: [a--b]}\n"),
        "extra step 'read'",
    ),
    "no-title": (capfile(CC, CREATE, "  create:\n"), "create: keys"),
    "empty-caption": (
        capfile(CC, "caption: Fixture caption of create.", "caption: ''"),
        "create: caption",
    ),
    "two-line-caption": (
        capfile(CC, "caption: Fixture caption of create.", 'caption: "a\\nb"'),
        "create: caption",
    ),
    "no-card": (capfile(CC, "cards: [iceberg--files-immutable]", "cards: []"), "create: cards"),
    "card-unresolved": (
        capfile(CC, "iceberg--files-immutable", "iceberg--no-such-card"),
        "iceberg--no-such-card",
    ),
    "schema": (capfile(CC, "label: Write", "label: 5"), "$.phases[0].label"),
    "catalog-from": (
        json_edit(
            f"{IDEM}/step_03_load_0002/catalog.json",
            lambda c: c[0].update(previous_metadata_location="warehouse/x.metadata.json"),
        ),
        "catalog:db.orders",
    ),
    "watermark-from": (
        text_edit(
            "captured",
            "extract/load_0002.meta.json",
            '"watermark_before": "2026-11-24T00:00:00Z"',
            '"watermark_before": "2026-11-23T00:00:00Z"',
        ),
        "watermark",
    ),
    "unreference-set": (
        json_edit(f"{IDEM}/step_09_expire/expire.json", lambda e: e["no_longer_referenced"].pop()),
        "no_longer_referenced",
    ),
    "unreference-outside-expire": (
        json_edit(f"{IDEM}/step_03_load_0002/metadata.json", lambda m: m["snapshots"].pop(0)),
        "unreferenced outside expire",
    ),
    "unknown-file": (
        json_edit(
            f"{IDEM}/step_02_load_0001/tree.json",
            lambda t: t.append({"path": "warehouse/idempotent/db/orders/x.tmp", "bytes": 1}),
        ),
        "x.tmp",
    ),
    "fold-not-final": (drop_from_tree, "fold(initial, steps) != final"),
    "rows-total": (
        json_edit(
            f"{IDEM}/step_03_load_0002/verify.json",
            lambda v: v["010_totals"][0].update(row_count=159),
        ),
        "rows_total",
    ),
    "rows-updated": (
        json_edit(f"{IDEM}/step_03_load_0002/step.json", lambda s: s.update(rows_updated=3)),
        "rows_updated",
    ),
    "rows-inserted": (
        json_edit(f"{IDEM}/step_03_load_0002/step.json", lambda s: s.update(rows_inserted=2)),
        "rows_inserted",
    ),
    "scan-rows": (
        json_edit(f"{IDEM}/step_07_time_travel/scan.json", lambda s: s.update(row_count=154)),
        "scan_rows",
    ),
    "scan-files": (
        json_edit(f"{IDEM}/step_06_read/scan.json", lambda s: s["planned_files"].pop()),
        "scan_files",
    ),
    "scan-unknown-snapshot": (
        json_edit(f"{IDEM}/step_06_read/scan.json", lambda s: s.update(snapshot_id=1)),
        "snapshot 1 is not in",
    ),
    "time-travel-never-current": (
        json_edit(
            f"{IDEM}/step_07_time_travel/scan.json",
            lambda s: s.update(snapshot_id=9215578011727154123, row_count=151),
        ),
        "never current",
    ),
    "extract-rows": (
        json_edit("extract/load_0002.meta.json", lambda m: m.update(row_count=8)),
        "extract_rows",
    ),
    "expire-snapshots": (
        json_edit(f"{IDEM}/step_09_expire/expire.json", lambda e: e["expired_snapshot_ids"].pop()),
        "snapshots_expired",
    ),
    "expire-deleted": (
        json_edit(f"{IDEM}/step_09_expire/expire.json", lambda e: e["deleted"].append("x")),
        "files_deleted",
    ),
    "captions-not-yaml": (capfile(CC, "trace: concept-commit", "trace: ["), "concept-commit: "),
    "steps-not-a-mapping": (steps_as_list, "steps must be a mapping"),
    "data-not-added": (
        text_edit(
            "captured",
            f"{IDEM}/step_02_load_0001/manifests/60666c27-fc30-4a04-9cd7-a6872a5af77b-m0.json",
            '"ADDED"',
            '"EXISTING"',
        ),
        "no single record count and ADDED snapshot",
    ),
    "manifest-in-no-list": (no_manifest_list_entry, "is in no manifest list"),
    "manifest-not-readable": (rename_readable_manifest, "no readable manifest"),
    "column-type": (float_column, "a column of type float"),
    "extract-sql-missing": (
        text_edit(
            "captured", "extract/load_0001.meta.json", "010_extract_window", "010_no_such_file"
        ),
        "is not a file in the repo",
    ),
    "scan-filter-without-day": (
        json_edit(f"{IDEM}/step_06_read/scan.json", lambda s: s.update(filter=None)),
        "names no day",
    ),
    "unreference-never-written": (ghost_snapshot, "which no earlier step wrote"),
}


def copy_inputs(tmp_path: Path) -> tuple[Path, Path]:
    captured = shutil.copytree(
        CAPTURED, tmp_path / "captured", ignore=shutil.ignore_patterns("traces")
    )
    return captured, shutil.copytree(CAPTIONS, tmp_path / "captions")


def run_main(captured: Path, captions: Path, out: Path) -> int:
    argv = ["--captured", str(captured), "--captions", str(captions), "--out", str(out)]
    return script().main(argv)


@pytest.mark.parametrize("case", FAILURES)
def test_disagreement_fails_with_its_reason_and_writes_nothing(
    case: str, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    edit, reason = FAILURES[case]
    captured, captions = copy_inputs(tmp_path)
    edit(captured, captions)
    assert run_main(captured, captions, tmp_path / "out") == 1
    error = capsys.readouterr().err
    assert error.startswith("error: "), error
    assert reason in error, error
    assert not (tmp_path / "out").exists()


def test_extract_duplicates_that_disagree_stay_in_the_trace(tmp_path: Path) -> None:
    captured, captions = copy_inputs(tmp_path)
    json_edit(
        f"{IDEM}/step_04_load_0003_run1/verify.json",
        lambda v: v.update({"050_extract_duplicates": []}),
    )(captured, captions)
    assert run_main(captured, captions, tmp_path / "out") == 0
    trace = json.loads((tmp_path / "out" / f"{QL}.json").read_text("utf-8"))
    assert checks(trace, "load-0003-run1-commit")["extract_duplicates"] == (1, 0, False)


def test_script_runs_with_its_default_capture_and_exits_1_without_captions(tmp_path: Path) -> None:
    command = [sys.executable, ROOT / "scripts/build_traces.py", "--out", tmp_path / "out"]
    ok = subprocess.run([*command, "--captions", CAPTIONS], capture_output=True, text=True)
    assert ok.returncode == 0, ok.stderr
    assert (tmp_path / "out" / f"{CO}.json").is_file()
    bad = subprocess.run(
        [*command, "--captions", tmp_path / "none"], capture_output=True, text=True
    )
    assert bad.returncode == 1
    assert "concept-commit.yaml" in bad.stderr and "Traceback" not in bad.stderr


def test_an_output_path_that_cannot_be_written_exits_1(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "out").write_text("a file, not a folder", "utf-8")
    assert script().main(["--captions", str(CAPTIONS), "--out", str(tmp_path / "out")]) == 1
    assert capsys.readouterr().err.startswith("error: cannot write")


def test_script_rejects_a_bad_argument_with_exit_2() -> None:
    result = subprocess.run(
        [sys.executable, ROOT / "scripts/build_traces.py", "--nope"], capture_output=True
    )
    assert result.returncode == 2


def test_make_traces_runs_the_builder(tmp_path: Path) -> None:
    out = (tmp_path / "out").as_posix()
    result = subprocess.run(
        ["make", "traces", f"CAPTIONS={CAPTIONS.as_posix()}", f"OUT={out}"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert (tmp_path / "out" / "question-naive.json").is_file()
