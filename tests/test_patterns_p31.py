"""P31 skew and late data on PostgreSQL 16; hand-typed expected values
from content/claims/p31.md.
Past Tuesdays 40, 38, 42, 40; Monday 11-23 has 30 events then 4 late; Tuesday 11-24 has 20:
S1 12, S2 3, S3 3, S4 2, S5 0. A station row is
[station, n, times_median, share, no_events, no_ratio, above_3_times]."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import pgcapture as pg

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p31" / "captured" / "capture.json"
CARDS = ROOT / "sql" / "patterns" / "p31" / "cards.sql"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_fixture(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    s = cap["fixture"]
    assert s["closes"] == ["closed"] * 5
    assert s["events"] == 214


def test_small_day_is_held(cap: Any) -> None:
    s = cap["tuesday"]
    assert (s["result"], s["hold"], s["days_row"]) == ("held", [20, 40.0], None)


def test_station_shape(cap: Any) -> None:
    assert cap["stations"] == [
        ["S1", 12, 4.0, "0.60", False, False, True, False],
        ["S2", 3, 1.0, "0.15", False, False, False, False],
        ["S3", 3, 1.0, "0.15", False, False, False, False],
        ["S4", 2, pytest.approx(2 / 3), "0.10", False, False, False, False],
        ["S5", 0, 0.0, "0.00", True, False, False, True],
    ]


def test_zero_median_flags_the_stations_that_did_send(cap: Any) -> None:
    silent = [None, "0.00", True, True, False, False]
    assert cap["stations_zero_median"] == [
        ["S1", 90, None, "0.90", False, True, False, False],
        ["S2", 10, None, "0.10", False, True, False, False],
        ["S3", 0, *silent],
        ["S4", 0, *silent],
        ["S5", 0, *silent],
    ]


def test_all_stations_silent(cap: Any) -> None:
    assert cap["stations_all_zero"] == [
        [f"S{i}", 0, None, None, True, True, False, False] for i in range(1, 6)
    ]


def test_exactly_three_times_is_not_flagged(cap: Any) -> None:
    # median 3: nine events is 3.0 times, ten is above
    assert cap["ratio_edge"] == {"9": [3.0, False], "10": [pytest.approx(10 / 3), True]}


def test_a_third_of_the_middle_count_is_not_flagged(cap: Any) -> None:
    # median 30: nine events is 0.3 times and flagged, ten is exactly a third and passes
    assert cap["quiet_edge"] == {
        "9": [pytest.approx(0.3), True],
        "10": [pytest.approx(1 / 3), False],
    }


def test_a_day_that_has_not_ended_is_not_closed(cap: Any) -> None:
    assert cap["too_early"] == {"result": "too early", "days": 0, "holds": 0}


def test_empty_day_is_always_held(cap: Any) -> None:
    assert cap["empty_day"] == {"no_history": "held", "accept_0_to_60": "held", "days": 0}


def test_relative_rule_starts_at_three_past_days(cap: Any) -> None:
    assert cap["history_depth"] == {"1": "closed", "2": "closed", "3": "held"}


def test_volume_limits_include_their_ends(cap: Any) -> None:
    assert cap["volume"] == {"27": "held", "28": "closed", "60": "closed", "61": "held"}


def test_hold_is_updated_and_keeps_its_start(cap: Any) -> None:
    s = cap["hold_rerun"]
    assert s["results"] == ["held", "held"]
    assert s["counts"] == [20, 22]
    assert s["same_start"] is True


def test_repairs_of_a_held_day(cap: Any) -> None:
    s = cap["accept"]
    assert (s["accept_25_to_60"], s["accept_20_to_60"]) == ("held", "closed")
    assert (s["day"], s["holds"]) == ([20, 1], 0)
    r = cap["resend"]
    assert r["added"] == [20, 0]
    assert (r["close"], r["day"], r["holds"]) == ("closed", [40, 1], 0)


def test_close_crash_and_lost_response(cap: Any) -> None:
    s = cap["close_crash"]
    assert s["after_crash"] == {"days": [], "published": 0, "holds": 1}
    assert (s["retry"], s["again"]) == ("closed", "already closed")
    assert s["end"] == {"days": [["2026-11-24", 40, 1]], "published": 40, "holds": 0}


def test_two_closers_and_a_loader_during_the_close(cap: Any) -> None:
    s = cap["two_closers"]
    assert s["waiting"] == "advisory:2"
    assert (s["first"], s["second"]) == ("closed", "already closed")
    assert s["published_is_what_was_read"] is True
    assert (s["days"], s["holds"]) == ([["2026-11-24", 40, 1]], 0)
    assert (s["published_has_loaded"], s["late"]) == (False, [["S2", 1]])


def test_the_same_two_closers_without_the_lock(cap: Any) -> None:
    s = cap["two_closers_without_lock"]
    assert s["waiting"] == "finished"  # nothing stopped the second closer
    assert (s["first"], s["second"]) == ("23505", "closed")


def test_arrival_time_misses_a_late_commit(cap: Any) -> None:
    s = cap["late"]
    assert s["by_id"] == [["S4", 4]]
    assert s["by_arrival"] == [["S4", 3]]


def test_restate(cap: Any) -> None:
    s = cap["late"]
    assert (s["added"], s["day"]) == (4, [34, 2])
    assert (s["added_again"], s["day_again"], s["late_after"]) == (0, [34, 2], [])
    assert s["open_day"] == "P0001"


def test_late_ids_of_one_day(cap: Any) -> None:
    # Monday: one in-flight load and three later events.
    # A late event of 11-17 belongs to another day.
    s = cap["late_ids"]
    monday = [["2026-11-23-inflight-001", "S4"]]
    monday += [[f"2026-11-23-late-00{i}", "S4"] for i in (1, 2, 3)]
    assert s["listed"] == monday
    # one more commits between looking and restating: the restate takes it too, 4 listed, 5 added
    assert (s["added"], s["listed_after"]) == (5, [])
    assert s["open_day"] == []  # loaded but never closed: nothing is late yet


def test_restate_crash_then_rerun(cap: Any) -> None:
    s = cap["restate_crash"]
    assert (s["day"], s["late"]) == ([30, 1], [["S4", 4]])
    assert (s["rerun"], s["end"], s["noop"]) == (4, [34, 2], 0)


def test_two_restates(cap: Any) -> None:
    s = cap["two_restates"]
    for name in ("commit", "commit_new_arrival", "abort"):
        assert s[name].pop("during_ids_are_the_first_30") is True, name
        assert s[name].pop("end_ids_are_all_events") is True, name
        assert s[name]["waiting"] == "advisory:2", name
    assert s["commit"] | {"waiting": 0} == {
        "waiting": 0, "during": [30, 1, 30], "first": 4, "second": 0, "end": [34, 2, 34],
    }  # fmt: skip
    assert s["commit_new_arrival"] | {"waiting": 0} == {
        "waiting": 0, "during": [30, 1, 30], "first": 4, "second": 1, "end": [35, 3, 35],
    }  # fmt: skip
    assert s["abort"] | {"waiting": 0} == {
        "waiting": 0, "during": [30, 1, 30], "first": "lost", "second": 4, "end": [34, 2, 34],
    }  # fmt: skip


def test_arrival_time_also_flags_a_published_event(cap: Any) -> None:
    s = cap["false_positive"]
    assert s["published"] is True
    assert s["by_arrival"] == [["S1", 1]]
    assert s["by_id"] == []
    assert s["delay"] == "1 day"


def test_utc_day_bounds(cap: Any) -> None:
    assert cap["utc_bounds"] == {"result": "closed", "published": ["first", "last", "offset"]}


def test_removing_a_wrong_event(cap: Any) -> None:
    s = cap["remove"]
    assert (s["open"], s["retry"], s["close"], s["count"]) == ("removed", "absent", "closed", 40)
    assert s["closed_day"] == "refused: day closed"
    c = cap["remove_during_close"]
    assert c["waiting"] == "advisory:2"
    assert (c["close"], c["drop"]) == ("closed", "refused: day closed")
    assert (c["count"], c["event_kept"]) == (41, True)
    k = cap["remove_crash"]
    assert (k["after_crash"], k["retry"]) == (1, "removed")
    assert cap["remove_last"] == {"drop": "removed", "close": "held"}


def test_calendar_finds_the_day_nobody_closed(cap: Any) -> None:
    s = cap["calendar"]
    assert s["not_closed"] == [["2026-11-27"]]
    assert (s["closed"], s["held"]) == (["2026-11-25"], ["2026-11-26"])
    assert s["empty_day_close"] == "held"
    assert s["after"] == []


def test_cards_ran_exactly_as_the_file_holds_them(cap: Any) -> None:
    cards = pg.steps(CARDS)
    assert set(cap["ran"]) == set(cards)
    for name, out in cap["ran"].items():
        assert out["sql"] == cards[name], name
        assert "sqlstate" not in out, (name, out)
