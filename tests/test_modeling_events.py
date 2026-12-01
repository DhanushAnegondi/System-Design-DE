"""M8 events and semi-structured data, PostgreSQL 16. Expected rows are worked by hand per delivery.

d1 e1 F1 door 12 (3.8, 4.1); d2 e2 F1 door 0 (4.0, 4.3); d3 e3 F2 door 30 (7.9, null);
d4 e1 again; d5 e4 F2 version 2 door 8 (8.4, 8.8); d6 e5 F1 door 5 (late, 09:54 3.7);
d7 e1 with door 99; d8 e6 F2 door 3 ("n/a"); d9 e7 F1 door 7 (10:04 top is e2's key, 10:24 free).
"""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import events

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "events" / "captured" / "capture.json"

# delivery: (schema_version, outcome, reason) after the first run
FIRST: list[tuple[str, int, str, str | None]] = [
    ("d1", 1, "accepted", None),
    ("d2", 1, "accepted", None),
    ("d3", 1, "accepted", None),
    ("d4", 1, "duplicate", None),
    ("d5", 2, "rejected", "unknown_version"),
    ("d6", 1, "accepted", None),
    ("d7", 1, "held", "content_conflict"),
    ("d8", 1, "rejected", "bad_type"),
    ("d9", 1, "held", "reading_conflict"),
]
READINGS_FIRST = [
    ["F1", "bottom", "09:59", "4.1", "e1"],
    ["F1", "bottom", "10:04", "4.3", "e2"],
    ["F1", "top", "09:54", "3.7", "e5"],
    ["F1", "top", "09:59", "3.8", "e1"],
    ["F1", "top", "10:04", "4.0", "e2"],
    ["F2", "bottom", "09:59", None, "e3"],
    ["F2", "top", "09:59", "7.9", "e3"],
]
READINGS_V2 = [["F2", "bottom", "10:04", "8.8", "e4"], ["F2", "top", "10:04", "8.4", "e4"]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def outcomes(state: Any) -> dict[str, tuple[Any, ...]]:
    return {f"d{row[0]}": tuple(row[1:]) for row in state["outcome"]}


@pytest.mark.parametrize(("delivery", "version", "outcome", "reason"), FIRST)
def test_first_run_outcome(
    cap: Any, delivery: str, version: int, outcome: str, reason: str | None
) -> None:
    assert outcomes(cap["first_run"])[delivery] == (version, outcome, reason)


def test_first_run_rows(cap: Any) -> None:
    state = cap["first_run"]
    assert [row[0] for row in state["event"]] == ["e1", "e2", "e3", "e5"]
    assert state["reading"] == READINGS_FIRST
    assert state["door_total"] == 47
    assert state["door_total_joined"] == 89
    # e1 keeps door 12: the held copy with 99 wrote nothing.
    assert [row[3] for row in state["event"]] == [12, 0, 30, 5]


def test_after_the_v2_rule(cap: Any) -> None:
    state = cap["after_v2"]
    got = outcomes(state)
    assert got["d5"] == (2, "accepted", None)
    assert got["d8"] == (1, "rejected", "bad_type")
    assert got["d7"] == (1, "held", "content_conflict")
    assert got["d9"] == (1, "held", "reading_conflict")
    assert [row[0] for row in state["event"]] == ["e1", "e2", "e3", "e4", "e5"]
    assert sorted(state["reading"], key=str) == sorted(READINGS_FIRST + READINGS_V2, key=str)
    assert state["door_total"] == 55
    assert cap["again"] == state


def test_crash_before_commit_leaves_nothing(cap: Any) -> None:
    assert cap["crash"]["inside"] == {"event": 1, "reading": 2, "outcome": 1}
    assert cap["crash"]["after"] == {"event": 0, "reading": 0, "outcome": 0}


def test_latest_reading_ignores_the_late_one(cap: Any) -> None:
    f1 = [row for row in cap["queries"]["latest"]["rows"] if row[0] == "F1"]
    assert f1 == [["F1", "bottom", "10:04", "4.3"], ["F1", "top", "10:04", "4.0"]]


def test_f2_average_before_and_after_v2(cap: Any) -> None:
    assert cap["f2_before"]["rows"] == [["7.90", 2, 1]]
    assert cap["f2_after"]["rows"] == [["8.37", 4, 3]]


def test_json_keeps_the_text_jsonb_keeps_the_last_key(cap: Any) -> None:
    assert cap["queries"]["json_vs_jsonb"]["rows"] == [['{"a":1,"a":2}', '{"a": 2}']]
    assert cap["queries"]["same_content"]["rows"] == [[False, True]]


def test_json_null_against_missing_key(cap: Any) -> None:
    # ->, ->>, jsonb_typeof, ?
    assert cap["queries"]["null_vs_missing"]["rows"] == [
        ["d3 bottom: JSON null", "null", None, "null", True],
        ["d5 top: key missing", None, None, None, False],
    ]


def test_cast_of_n_a_is_refused(cap: Any) -> None:
    assert cap["cast_error"]["sqlstate"] == "22P02"
    assert "n/a" in cap["cast_error"]["error"]


def test_each_delivery_has_its_readings(cap: Any) -> None:
    rows = cap["queries"]["per_delivery"]["rows"]
    per = {n: sum(row[0] == n for row in rows) for n in range(1, 10)}
    assert per == {1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 2, 8: 1, 9: 2}


def test_generated_column(cap: Any) -> None:
    assert cap["queries"]["generated"]["rows"] == [
        ["e1", 1],
        ["e2", 1],
        ["e3", 1],
        ["e4", 2],
        ["e5", 1],
    ]


def test_estimate() -> None:
    assert events.estimate() == {
        "messages_a_day": 28_800_000,
        "raw_bytes_a_day": 11_520_000_000,
        "reading_rows_a_day": 57_600_000,
    }
