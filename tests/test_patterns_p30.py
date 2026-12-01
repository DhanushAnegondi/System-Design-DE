"""P30 capture. Expected values are the claim sheet's capture plan, worked by hand per check."""

import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest

from sdde import stalls

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p30" / "captured" / "capture.json"

# check: (group state, members, rows, [(committed, log end, lag, unread age minutes)] per partition)
CHECKS = {
    "A": ("Stable", 1, 3, [(2, 2, 0, None), (1, 1, 0, None)]),
    "B": ("Empty", 0, 3, [(2, 5, 3, 9), (1, 2, 1, 8)]),
    "C": ("Empty", 0, 6, [(2, 5, 3, 10), (1, 2, 1, 9)]),
    "C_restart": ("Stable", 1, 7, [(5, 5, 0, None), (2, 2, 0, None)]),
    "D": ("Stable", 1, 9, [(7, 7, 0, None), (2, 2, 0, None)]),
    "E": ("Stable", 1, 9, [(7, 7, 0, None), (2, 2, 0, None)]),
    "F": ("Empty", 0, 9, [(7, 12, 5, 1), (2, 3, 1, 30)]),
}


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def stations(cap: Any, check: str) -> dict[str, tuple[int | None, bool]]:
    rows = cap["checks"][check]["stations"]
    assert len(rows) == 4, check
    return {
        r["station_id"]: (None if r["age_s"] is None else r["age_s"] // 60, r["silent"])
        for r in rows
    }


@pytest.mark.parametrize("check", CHECKS)
def test_group_lag_and_rows_per_check(cap: Any, check: str) -> None:
    state, members, rows, partitions = CHECKS[check]
    seen = cap["checks"][check]
    assert (seen["group_state"], seen["members"], seen["rows"]) == (state, members, rows)
    assert [p["partition"] for p in seen["partitions"]] == [0, 1]
    for got, (committed, log_end, lag, age) in zip(seen["partitions"], partitions, strict=True):
        assert (got["committed"], got["log_end"], got["lag"]) == (committed, log_end, lag)
        assert got["oldest_unread_age_s"] == (None if age is None else age * 60)
        assert got["behind"] is (age is not None and age > 5)
    assert state in seen["describe_state"] and "LAG" in seen["describe"]


def test_one_silent_station_hides_behind_a_fresh_table(cap: Any) -> None:
    assert cap["checks"]["D"]["table_age_s"] == 60
    assert stations(cap, "D") == {
        "S1": (2, False),
        "S2": (1, False),
        "S3": (20, True),
        "S4": (None, True),
    }


def test_a_station_that_never_sent_fails_from_the_first_check(cap: Any) -> None:
    for check in CHECKS:
        assert stations(cap, check)["S4"] == (None, True), check


def test_source_stopped_has_no_lag_and_an_old_table(cap: Any) -> None:
    assert [p["lag"] for p in cap["checks"]["E"]["partitions"]] == [0, 0]
    assert cap["checks"]["E"]["table_age_s"] == 19 * 60


def test_rows_are_keyed_by_the_log_position(cap: Any) -> None:
    table = cap["table"]
    assert len(table) == 9
    assert len({(r[0], r[1]) for r in table}) == 9


def test_record_time_is_the_producers_create_time(cap: Any) -> None:
    assert cap["topic_config"]["message.timestamp.type"] == "CreateTime"
    assert cap["topic_config"]["retention.ms"] == "-1"
    read = [p["oldest_unread_type"] for c in cap["checks"].values() for p in c["partitions"]]
    assert {t for t in read if t} == {"CreateTime"}


def test_deadline_from_the_expected_days(cap: Any) -> None:
    rows = cap["deadline"]["from_expected_days"]
    assert [(r["day"], r["state"]) for r in rows] == [
        ("2026-11-16", "met"),
        ("2026-11-17", "missed: late"),
        ("2026-11-18", "missed: not there"),
        ("2026-11-19", "pending"),
    ]
    # A check that starts from what was published never sees the other two days.
    assert cap["deadline"]["from_publications"] == ["2026-11-16", "2026-11-17"]


def test_published_exactly_at_the_deadline_is_met() -> None:
    due = datetime(2026, 11, 17, 7, 0, tzinfo=UTC)
    later = due.replace(minute=30)
    assert stalls.deadline_state(due, due, later) == "met"
    assert stalls.deadline_state(due, due.replace(second=1), later) == "missed: late"
    assert stalls.deadline_state(due, None, due) == "pending"
    assert stalls.deadline_state(due, None, due.replace(second=1)) == "missed: not there"


def test_limits_are_strictly_over() -> None:
    # Practice: S2 is exactly 10 minutes old; p1's oldest unread has waited 30 s, p2's 20 minutes.
    assert not stalls.silent(600) and stalls.silent(601) and stalls.silent(None)
    assert not stalls.behind(300) and stalls.behind(301)
    assert not stalls.behind(30) and stalls.behind(20 * 60) and not stalls.behind(None)


def test_estimate(cap: Any) -> None:
    assert cap["estimate"] == {
        "records_left_after_stop": 120_000,
        "seconds_to_clear": 400,
        "minutes_until_alarm": 6,
    }
    assert stalls.seconds_to_clear(1_000, 50, 70) == 50
    assert stalls.seconds_to_clear(1_000, 50, 40) is None  # grows by 10 a second
