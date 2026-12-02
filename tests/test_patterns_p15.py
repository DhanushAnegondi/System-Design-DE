"""P15 sessionization: the batch SQL on PostgreSQL 16 and the pure-Python simulation of the same
rules. Expected sessions typed by hand per rider from content/claims/p15.md: [rider, start, end,
events]. The same expectations are asserted on both, so neither is checked against the other."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde.sessions import day_check, sessionize

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p15" / "captured" / "capture.json"

U2 = [["u2", "10:00", "10:00", 1], ["u2", "10:10", "10:10", 1]]
BATCH_1 = [["u1", "09:00", "09:04", 2], ["u1", "09:22", "09:28", 2], *U2]
BRIDGED = [["u1", "09:00", "09:28", 5], *U2]
UPSERT_ONLY = [["u1", "09:00", "09:28", 5], ["u1", "09:22", "09:28", 2], *U2]
NEW_ONLY = [
    ["u1", "09:00", "09:04", 2],
    ["u1", "09:13", "09:13", 1],
    ["u1", "09:22", "09:28", 2],
    *U2,
]
P_BATCH_1 = [["u9", "12:00", "12:08", 2], ["u9", "12:30", "12:35", 2]]
P_THREE = [["u9", "12:00", "12:08", 2], ["u9", "12:19", "12:19", 1], ["u9", "12:30", "12:35", 2]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


@pytest.fixture(scope="module", params=["postgres", "simulation"])
def run(request: pytest.FixtureRequest, cap: Any) -> Any:
    return cap if request.param == "postgres" else cap["simulation"]


def test_the_run_is_postgresql_16_and_the_simulation_says_so(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["simulation"]["captured"] is False
    assert "lag(event_at)" in cap["sql"]["steps.sql"]


def test_batch_one(run: Any) -> None:
    assert run["s1"]["sessions"] == BATCH_1
    assert run["s1"]["held"] == []


def test_the_late_event_joins_two_sessions(run: Any) -> None:
    assert run["s2"]["sessions"] == BRIDGED


def test_upsert_without_delete_keeps_the_old_session(run: Any) -> None:
    assert run["s3"]["sessions"] == UPSERT_ONLY
    assert sum(row[3] for row in run["s3"]["sessions"] if row[0] == "u1") == 7
    assert run["s3"]["u1_events_stored"] == 5


def test_sessionizing_only_the_new_event(run: Any) -> None:
    assert run["s4"]["sessions"] == NEW_ONLY


def test_the_same_batch_and_event_again(run: Any) -> None:
    assert run["s5"]["batch_two_twice"] == BRIDGED
    assert run["s5"]["e5_delivered_again"] == BRIDGED


def test_the_same_id_with_another_time_is_held(run: Any) -> None:
    assert run["s6"]["sessions"] == BRIDGED
    assert run["s6"]["held"] == [["e5", "u1", "09:17"]]


def test_erasing_the_bridge_splits_the_session(run: Any) -> None:
    assert run["s7"]["sessions"] == BATCH_1


def test_a_failure_between_delete_and_insert_changes_nothing(run: Any) -> None:
    s8 = run["s8"]
    assert s8["sessions_after_failure"] == BATCH_1
    assert s8["events_after_failure"] == 6
    assert s8["sessions_after_rerun"] == BRIDGED


def test_exactly_ten_minutes_under_both_rules(run: Any) -> None:
    assert run["s9"]["ten_or_more_starts_new"] == U2
    assert run["s9"]["more_than_ten_starts_new"] == [["u2", "10:00", "10:10", 2]]


def test_repeats_inside_one_batch(run: Any) -> None:
    repeats = run["repeats_in_one_batch"]
    assert repeats["sessions"] == [["u1", "09:00", "09:05", 2]]
    assert repeats["held"] == [["e2", "u1", "09:07"]]


def test_practice(run: Any) -> None:
    practice = run["practice"]
    assert practice["batch_1"] == P_BATCH_1
    assert practice["batch_2"] == P_THREE
    assert practice["batch_3"] == [["u9", "12:00", "12:19", 4], ["u9", "12:30", "12:35", 2]]
    assert practice["batch_3_deleted"] == [["u9", "12:00"], ["u9", "12:19"]]
    assert practice["erased"] == P_THREE


def test_three_steps_show_the_differences(cap: Any) -> None:
    # rider, event, time, previous time, 1 when a session starts, session number
    assert [row for row in cap["three_steps"] if row[0] == "u1"] == [
        ["u1", "e1", "09:00", None, 1, 1],
        ["u1", "e2", "09:04", "09:00", 0, 1],
        ["u1", "e5", "09:13", "09:04", 0, 1],
        ["u1", "e3", "09:22", "09:13", 0, 1],
        ["u1", "e4", "09:28", "09:22", 0, 1],
    ]
    assert [row[4:] for row in cap["three_steps"] if row[0] == "u2"] == [[1, 1], [1, 2]]


def test_the_daily_check_on_a_visit_across_midnight() -> None:
    # 23:56 on day 0 and 00:03 on day 1, as minutes from the start of day 0: one visit.
    events = [("m1", "u4", 1436), ("m2", "u4", 1443)]
    visits = sessionize(events)
    assert visits == [["u4", 1436, 1443, 2]]
    assert day_check(events, visits, "u4", 0) == (2, 2)
    assert day_check(events, visits, "u4", 1) == (2, 2)
    # A stored event that no visit counts still raises the alarm.
    assert day_check([*events, ("m3", "u4", 1450)], visits, "u4", 1) == (2, 3)


def test_a_client_that_never_goes_quiet(cap: Any) -> None:
    assert cap["simulation"]["heartbeat"] == {"every_minutes": 5, "events": 288, "sessions": 1}


def test_estimate(cap: Any) -> None:
    assert cap["simulation"]["estimate"] == {
        "raw_bytes": 240_000_000,
        "running_bytes": 10_000_000,
        "ten_times_raw_bytes": 2_400_000_000,
        "ten_times_running_bytes": 100_000_000,
    }
