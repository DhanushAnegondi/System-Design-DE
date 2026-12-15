"""The Delta capture, run twice into temporary folders.

Row counts and per-version add/remove record counts are copied by hand from data/orders/DEFECTS.md
and the delta-rs merge metrics (4+3+151, 5+2+153).
"""

import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, cast

import pytest

from sdde.capture.delta import validate_log
from sdde.trace.build import apply
from sdde.trace.model import State, parse_trace

ROOT = Path(__file__).resolve().parents[2]
STEPS = ["create", "load-0001", "load-0002", "load-0003", "read", "time-travel", "backfill"]
# version -> (records added, records of the files removed)
VERSIONS: dict[int, tuple[list[int], list[int]]] = {
    0: ([], []),
    1: ([155], []),
    2: ([158], [155]),
    3: ([160], [158]),
    4: ([154], [160]),
}


def run(out: Path) -> Path:
    command = [sys.executable, str(ROOT / "scripts/capture_delta.py"), "--out", str(out)]
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    return out


@pytest.fixture(scope="module")
def runs(tmp_path_factory: pytest.TempPathFactory) -> tuple[Path, Path]:
    return run(tmp_path_factory.mktemp("delta a")), run(tmp_path_factory.mktemp("delta b"))


def trace_of(out: Path) -> dict[str, Any]:
    return json.loads((out / "traces/delta-transaction-log.json").read_text("utf-8"))


def commit(out: Path, version: int) -> list[dict[str, Any]]:
    return json.loads((out / f"delta/commits/{version:020d}.json").read_text("utf-8"))


def test_steps_rows_and_fold(runs: tuple[Path, Path]) -> None:
    trace = parse_trace(trace_of(runs[0]))
    assert [s["id"] for s in trace["steps"]] == STEPS
    assert [s.get("checks", [])[0]["actual"] for s in trace["steps"]] == [
        0,
        155,
        158,
        160,
        5,
        155,
        154,
    ]
    state: State = {"files": {}, "pointers": {}, "rows": {}}
    for step in trace["steps"]:
        apply(state, step["diff"])
    assert state == trace["final"]


def test_each_version_adds_and_removes_what_its_log_says(runs: tuple[Path, Path]) -> None:
    trace = trace_of(runs[0])
    writes = [s for s in trace["steps"] if s["diff"]["pointers"]]
    assert [s["diff"]["pointers"][0]["to"] for s in writes] == ["0", "1", "2", "3", "4"]
    for version, step in zip(VERSIONS, writes, strict=True):
        data = [f for f in step["diff"]["files"] if f["kind"] == "data"]
        added, removed = VERSIONS[version]
        assert [f["records"] for f in data if f["op"] == "write"] == added
        assert [f["records"] for f in data if f["op"] == "unreference"] == removed
        actions = commit(runs[0], version)
        for key, op in (("add", "write"), ("remove", "unreference")):
            logged = {f"delta-warehouse/{a[key]['path']}" for a in actions if key in a}
            assert logged == {f["path"] for f in data if f["op"] == op}
        log = next(f for f in step["diff"]["files"] if f["kind"] == "metadata")
        assert log["view"] == f"captured/delta/commits/{version:020d}.json"
        assert log["bytes"] == (runs[0] / log["path"]).stat().st_size


def test_no_machine_path_or_user_name_in_any_output(runs: tuple[Path, Path]) -> None:
    secret = re.compile(
        rb"Users|AppData|DE_LT|System( |%20)Design|file:/+[A-Za-z]:|delta%20a|delta a"
    )
    home = Path.home().name.encode()
    for path in runs[0].rglob("*"):
        if path.is_file():
            body = path.read_bytes()
            assert not secret.search(body), path
            assert home.lower() not in body.lower(), path
    # Only the prefix changed: the location action is still there.
    assert "warehouse/" in commit(runs[0], 0)[0]["commitInfo"]["operationParameters"]["location"]


def same_each_run(value: object, key: str = "") -> object:
    """The value with what delta-rs makes anew each run blanked.

    Parquet sizes move by a few bytes: merge output rows are written in a different order each
    time. Map keys come in random order, also inside JSON strings.
    """
    if key in {"bytes", "size", "at"} or key.endswith("_time_ms"):
        return "-"
    if isinstance(value, dict):
        items = cast("dict[str, object]", value).items()
        return {same_each_run(k): same_each_run(v, k) for k, v in items}
    if isinstance(value, list):
        return sorted(
            (same_each_run(v) for v in cast("list[object]", value)),
            key=lambda v: json.dumps(v, sort_keys=True),
        )
    if isinstance(value, str) and value.startswith(("{", "[")):
        return same_each_run(json.loads(value))
    if isinstance(value, str):
        return re.sub(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", "ID", value)
    return "MS" if isinstance(value, int) and value > 10**12 else value


def test_two_runs_differ_only_in_engine_made_ids_clocks_and_sizes(runs: tuple[Path, Path]) -> None:
    def everything(out: Path) -> str:
        files = [p for p in (out / "delta").rglob("*.json") if p.parent.name != "log"]
        files.append(out / "traces/delta-transaction-log.json")
        values = [same_each_run(json.loads(p.read_text("utf-8"))) for p in files]
        return "\n".join(sorted(json.dumps(v, sort_keys=True) for v in values))

    assert everything(runs[0]) == everything(runs[1])
    assert b"\r\n" not in (runs[0] / "traces/delta-transaction-log.json").read_bytes()


def test_mutated_log_is_rejected(tmp_path: Path) -> None:
    log = tmp_path / "00000000000000000000.json"
    log.write_text('{"add":{"path":"first.parquet"}}\n', encoding="utf-8")
    validate_log(tmp_path, ["first.parquet"])
    log.write_text('{"add":{"path":"wrong.parquet"}}\n', encoding="utf-8")
    with pytest.raises(ValueError, match="disagree"):
        validate_log(tmp_path, ["first.parquet"])
