"""P05 capture. Outcomes are the claim sheet's practice table, worked by hand; offsets 0 to 7."""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from sdde import windowdedup as wd

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p05" / "captured" / "capture.json"
IDS = ["e1", "e2", "e1", "e3", "e2", "e3", "e1", "e4"]
A, R, C = "accepted", "repeat", "conflict"
TEN = [A, A, R, A, R, C, A, A]
TWENTY = [A, A, R, A, R, C, R, A]
MEMORY_LOST = [A, A, R, A, A, A, A, A]
EVERY = [A] * 8


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def words(run: Any) -> list[str]:
    assert [row[:2] for row in run["outcomes"]] == [[n, i] for n, i in enumerate(IDS)]
    return [row[2] for row in run["outcomes"]]


def test_exactly_the_window_apart_is_a_copy() -> None:
    first = datetime(2026, 11, 27, 10, 0)
    ten = timedelta(minutes=10)
    assert wd.decide((first, "h"), first + ten, "h", ten) == R
    assert wd.decide((first, "h"), first + ten, "other", ten) == C
    assert wd.decide((first, "h"), first + ten + timedelta(seconds=1), "h", ten) == A
    assert wd.decide(None, first, "h", ten) == A
    assert wd.decide((first, "h"), first, "h", None) == A  # no dedup


def test_log_is_the_eight_readings(cap: Any) -> None:
    assert [row[0] for row in cap["log"]] == list(range(8))
    assert [row[2]["event_id"] for row in cap["log"]] == IDS
    assert all(row[1] == row[2]["sensor_id"] for row in cap["log"])
    assert cap["producer_config"]["enable.idempotence"] is True
    assert cap["kafka"]["librdkafka"]


def test_outcomes_per_window(cap: Any) -> None:
    windows = cap["windows"]
    assert words(windows["none"]) == EVERY
    assert words(windows["1"]) == EVERY
    assert words(windows["10"]) == TEN
    assert words(windows["20"]) == TWENTY
    assert words(windows["forever"]) == TWENTY
    for name, run in windows.items():
        accepted = [row[0] for row in run["outcomes"] if row[2] == A]
        assert run["readings"] == accepted, name
    assert windows["10"]["conflicts"] == [
        [5, {"sensor_id": "S1", "measured_at": "2026-11-27T10:04:00+00:00", "temperature": 9.9}]
    ]


def test_remembered_ids_in_memory_are_lost_on_restart(cap: Any) -> None:
    assert cap["memory_restart"]["starts"] == [0, 4]
    assert words(cap["memory_restart"]) == MEMORY_LOST
    assert cap["table_restart"]["starts"] == [0, 4]
    assert words(cap["table_restart"]) == TEN


def test_crash_before_commit_leaves_nothing(cap: Any) -> None:
    crash = cap["crash"]
    assert crash["killed_exit_code"] != 0
    assert crash["other_session"] == {
        "outcome_offsets": [0, 1, 2],
        "reading_offsets": [0, 1],
        "seen_ids": ["e1", "e2"],
        "next_offset": 3,
    }
    assert crash["restart_from"] == 3
    clean = cap["windows"]["10"]
    for part in ("outcomes", "readings", "seen", "conflicts"):
        assert crash["final"][part] == clean[part] and clean[part], part


@pytest.mark.parametrize("variant", ["seen_kept", "seen_cleared"])
def test_replay_changes_nothing(cap: Any, variant: str) -> None:
    replay = cap["replay"][variant]
    assert replay["start"] == 0 and replay["records_read"] == 8
    before, after = replay["before"], replay["after"]
    assert before["readings"] == [0, 1, 3, 6, 7]
    assert len(before["outcomes"]) == 8
    assert after == before
    assert (before["seen"] == []) is (variant == "seen_cleared")


def test_estimate(cap: Any) -> None:
    assert cap["estimate"] == {
        "readings_per_second": 167,
        "ids_10_minutes": 100_000,
        "bytes_10_minutes": 10_000_000,
        "ids_24_hours": 14_400_000,
        "bytes_24_hours": 1_440_000_000,
    }
