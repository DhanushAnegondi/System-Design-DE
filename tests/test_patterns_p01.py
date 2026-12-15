"""P01 full and incremental loads, PostgreSQL 16. Expected rides and outcomes typed by hand."""

import json
import os
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

import pytest

from sdde import loads

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p01" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def ids(rows: list[Any]) -> list[str]:
    return [row[0] for row in rows]


def copy_of(rows: list[Any]) -> dict[str, tuple[Any, ...]]:
    """ride: (fare, version, stamp[, is_deleted])"""
    assert rows
    return {row[0]: tuple(row[1:]) for row in rows}


def test_first_runs(cap: Any) -> None:
    s = cap["s1"]
    assert ids(s["full"]["copy"]) == ["r01", "r02", "r03"]
    assert s["run"]["outcomes"] == {"r01": "inserted", "r02": "inserted", "r03": "inserted"}
    assert (s["run"]["watermark_before"], s["run"]["watermark_after"]) == (None, "09:20")


def test_full_drops_the_deleted_ride_incremental_keeps_it(cap: Any) -> None:
    s = cap["s2"]
    assert ids(s["full"]["copy"]) == ["r02", "r03", "r04"]
    assert s["run"]["outcomes"] == {"r02": "updated", "r03": "duplicate", "r04": "inserted"}
    assert s["run"]["watermark_after"] == "10:02"
    assert ids(s["run"]["copy"]) == ["r01", "r02", "r03", "r04"]


def test_late_commit(cap: Any) -> None:
    s = cap["s3"]
    assert ids(s["while_open"]["read"]) == ["r02", "r04", "r06"]
    assert s["while_open"]["watermark_after"] == "10:04"
    assert s["without_overlap"]["read"] == []
    assert s["without_overlap"]["watermark_after"] == "10:04"
    assert s["with_overlap"]["outcomes"] == {
        "r02": "duplicate",
        "r04": "duplicate",
        "r05": "inserted",
        "r06": "duplicate",
    }
    assert ids(s["after_r07"]["read"]) == ["r02", "r04", "r05", "r06"]
    assert "r07" not in ids(s["after_r07"]["copy"])


def test_replayed_extract_is_ignored(cap: Any) -> None:
    s = cap["s4"]
    assert s["outcomes"] == {"r01": "duplicate", "r02": "stale", "r03": "duplicate"}
    assert (s["watermark_before"], s["watermark_after"]) == ("10:04", "10:04")
    assert copy_of(s["copy"])["r02"][:2] == ("3.50", 2)


def test_edit_without_stamp_and_two_keys_apart(cap: Any) -> None:
    s = cap["s5"]
    assert "r03" not in ids(s["run"]["read"])
    assert ids(s["source"]) == ["r02", "r03", "r04", "r05", "r06", "r07"]
    assert ids(s["copy"]) == ["r01", "r02", "r03", "r04", "r05", "r06"]
    assert copy_of(s["source"])["r03"][0] == "4.40"
    assert copy_of(s["copy"])["r03"][0] == "4.00"


def test_reconcile(cap: Any) -> None:
    s = cap["s6"]
    assert s["reconcile"]["outcomes"] == {
        "r01": "marked_deleted",
        "r02": "duplicate",
        "r03": "conflict",
        "r04": "duplicate",
        "r05": "duplicate",
        "r06": "duplicate",
        "r07": "inserted",
    }
    assert s["replay_s1"]["outcomes"] == {"r01": "conflict", "r02": "stale", "r03": "duplicate"}
    assert s["replay_higher"]["outcomes"] == {"r01": "conflict"}
    assert copy_of(s["replay_higher"]["copy"])["r01"] == ("2.00", 1, "09:00", True)
    assert s["short_read"]["refused"] is True
    assert s["short_read"]["copy"] == s["replay_higher"]["copy"]
    # A later check applies a higher version and leaves the marked ride alone.
    assert s["again"]["outcomes"]["r05"] == "updated"
    assert "r01" not in s["again"]["outcomes"]
    assert copy_of(s["again"]["copy"])["r01"][3] is True


def test_crash_before_commit(cap: Any) -> None:
    s = cap["s7"]
    assert (s["inside"]["r04"], s["inside"]["watermark"]) == ("5.50", "10:10")
    assert (s["after_crash"]["r04"], s["after_crash"]["watermark"]) == ("5.00", "10:04")
    assert s["rerun"]["outcomes"]["r04"] == "updated"
    assert s["rerun"]["watermark_after"] == "10:10"


def test_second_run_waits_for_the_lock(cap: Any) -> None:
    s = cap["s8"]
    assert s["b_waiting"]["wait_event_type"] == "Lock"
    assert s["b_done_before_commit"] is False
    assert (s["watermark_before"], s["a"]["watermark_after"]) == ("10:10", "10:21")
    assert s["b_read"] == "10:21"


def test_pages_that_share_a_stamp(cap: Any) -> None:
    s = cap["s9"]
    assert [ids(p) for p in s["by_time"]] == [["r08", "r09"], []]
    assert [ids(p) for p in s["by_key"]] == [["r08", "r09"], ["r10"]]
    assert ids(s["new_read"]) == ["r11"]


def test_replace_safety(cap: Any) -> None:
    s = cap["s10"]
    old = ["r02", "r03", "r04"]
    assert ids(s["reader_during"]) == old
    assert len(s["writer_during"]) > 3
    assert ids(s["after_crash"]) == old
    assert (s["empty"]["refused"], s["one_row"]["refused"]) == (True, True)
    assert ids(s["one_row"]["copy"]) == old
    assert s["old_snapshot_rows"] == 0
    assert s["rows_after_truncate_reload"] == 10


@pytest.mark.parametrize(
    ("version", "stored", "same", "deleted", "expected"),
    [
        (1, 2, False, False, "stale"),
        (2, 2, True, False, "duplicate"),
        (2, 2, False, False, "conflict"),
        (1, 2, False, True, "stale"),
        (2, 2, True, True, "conflict"),
        (3, 2, False, True, "conflict"),
    ],
)
def test_rules_for_a_row_that_was_not_written(
    version: int, stored: int, same: bool, deleted: bool, expected: str
) -> None:
    assert loads.refused(version, stored, same, deleted) == expected


class Recorder:
    """A connection that only records what runs on it, in order."""

    def __init__(self, name: str, log: list[str]) -> None:
        self.name, self.log, self.row = name, log, None

    @contextmanager
    def transaction(self) -> Generator[None]:
        self.log.append(f"{self.name} begin")
        yield
        self.log.append(f"{self.name} commit")

    def execute(self, statement: str, params: Any = None) -> "Recorder":
        names = {sql: step for step, sql in (loads.S | loads.T).items()}
        self.log.append(f"{self.name} {names[statement]}")
        return self

    def fetchall(self) -> list[Any]:
        return []


def test_reconcile_reads_the_source_only_after_it_holds_the_lock() -> None:
    log: list[str] = []
    tgt, src = Recorder("tgt", log), Recorder("src", log)
    loads.reconcile(tgt, src, loads.T["upsert"])  # type: ignore[arg-type]
    read = log.index("src read_all")
    assert log.index("tgt begin") < log.index("tgt lock_watermark") < read
    assert read < log.index("tgt commit")


def test_estimate() -> None:
    assert loads.estimate() == {
        "full_load_bytes": 2_000_000_000,
        "incremental_bytes_a_day": 25_000_000,
    }
