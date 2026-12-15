"""P29 profiling observers on PostgreSQL 16; hand-typed expected values
from content/claims/p29.md.
History: 7 days of 40 rides, fares cycling 8 to 16, so usual rows 40 and usual middle fare 12.
A profile is [rows, zone_missing, fare_missing, id_problems, other_day, fare_middle, usual_days,
usual_rows, usual_fare, failed]."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import pgcapture as pg

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p29" / "captured" / "capture.json"
CARDS = ROOT / "sql" / "patterns" / "p29" / "cards.sql"
USUAL = [7, 40.0, 12.0]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def live(day: int, batch: str, rows: int, total: str) -> list[Any]:
    return [f"2026-03-{day:02}", batch, rows, total]


def test_history_publishes(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["history"] == {"results": ["published"] * 7, "rides": 280}


def test_day8_each_batch_fails_its_own_rule(cap: Any) -> None:
    s = cap["day8"]
    assert s["d8-cents"] == {
        "result": "held",
        "profile": [40, 0, 0, 0, 0, 1200.0, *USUAL, ["fare"]],
    }
    assert s["d8-zones"] == {
        "result": "held",
        "profile": [40, 10, 0, 0, 0, 12.0, *USUAL, ["zones"]],
    }
    assert s["d8-short"] == {"result": "held", "profile": [20, 0, 0, 0, 0, 12.0, *USUAL, ["rows"]]}
    assert s["d8-empty"] == {
        "result": "held",
        "profile": [0, 0, 0, 0, 0, None, *USUAL, ["no_rows", "rows"]],
    }
    assert s["d8-good"] == {"result": "published", "profile": [40, 0, 0, 0, 0, 12.0, *USUAL, []]}
    assert s["override_cents"] == "stale"
    assert s["good_again"] == "duplicate"
    # 40 rides cycling 8..16 add up to 480
    assert s["live"] == live(8, "d8-good", 40, "480.00")


def test_first_ever_empty_batch_is_held_by_the_row_rule_alone(cap: Any) -> None:
    assert cap["first_empty"] == {"result": "held", "failed": ["no_rows"]}


def test_accepted_empty_day_stays_out_of_the_baseline(cap: Any) -> None:
    s = cap["empty_baseline"]
    assert s["empty"] == "published"
    assert (s["later"], s["usual_days"], s["usual_rows"]) == ("published", 3, 40.0)


def test_relative_rules_start_at_three_days(cap: Any) -> None:
    assert cap["history_depth"] == {"2": ["published", []], "3": ["held", ["rows"]]}


def test_limits_include_their_ends(cap: Any) -> None:
    ok: list[object] = ["published", []]
    assert cap["limits"] == {
        "rows_27": ["held", ["rows"]],
        "rows_28": ok,
        "rows_60": ok,
        "rows_61": ["held", ["rows"]],
        "fare_5.99": ["held", ["fare"]],
        "fare_6": ok,
        "fare_24": ok,
        "fare_24.01": ["held", ["fare"]],
        "zones_2": ok,
        "zones_3": ["held", ["zones"]],
    }


def test_invalid_rows_cannot_be_overridden(cap: Any) -> None:
    held = {"result": "held", "after_override": "held"}
    assert cap["invalid"] == {
        "all_fares_missing": held | {"failed": ["fare_missing"]},
        "nan_fare": held | {"failed": ["fare_missing"]},
        "negative_fare": held | {"failed": ["fare_missing"]},
        "repeated_id": held | {"failed": ["ids"]},
        "missing_id": held | {"failed": ["ids"]},
        "other_day": held | {"failed": ["other_day"]},
        "no_day": held | {"failed": ["other_day"]},
    }


def test_replay_of_an_overridden_batch_is_not_judged_again(cap: Any) -> None:
    assert cap["replay"] == {"result": "duplicate", "status": "published", "rides": 40}


def test_older_versions_are_stale(cap: Any) -> None:
    s = cap["stale"]
    assert s["older"] == "stale"
    assert s["live_after_older"] == live(8, "v2", 40, "480.00")
    assert s["held_after_newer_staged"] == "stale"
    assert s["live_after_held"] == live(8, "v2", 40, "480.00")
    assert (s["older_than_a_held"], s["live_day9"]) == ("stale", [])


def test_second_publisher_waits_and_gets_duplicate(cap: Any) -> None:
    s = cap["two_publishers"]
    assert s["waiting"] == "advisory:1"
    assert (s["first"], s["second"]) == ("published", "duplicate")
    assert s["statuses"] == [["v1", "replaced"], ["v2", "published"]]
    assert (s["live"], s["profiles"]) == (live(8, "v2", 40, "520.00"), ["v1", "v2"])


def test_staging_waits_for_a_publish(cap: Any) -> None:
    s = cap["stage_during_publish"]
    assert s["waiting"] == "advisory:1"
    assert (s["first"], s["stage"], s["next"]) == ("published", "staged", "published")
    assert s["statuses"] == [["v1", "replaced"], ["v2", "replaced"], ["v3", "published"]]
    assert s["live"] == live(8, "v3", 40, "560.00")


def test_crash_before_commit_changes_nothing(cap: Any) -> None:
    s = cap["crash"]
    before = {
        "statuses": [["v1", "published"], ["v2", "staged"]],
        "live": live(8, "v1", 40, "480.00"),
        "profiles": ["v1"],
    }
    assert s["before"] == before
    assert s["after_crash"] == before
    assert (s["retry"], s["lost_response"]) == ("published", "duplicate")
    assert s["end"] == {
        "statuses": [["v1", "replaced"], ["v2", "published"]],
        "live": live(8, "v2", 40, "520.00"),
        "profiles": ["v1", "v2"],
    }


def test_same_batch_id_staged_twice(cap: Any) -> None:
    assert cap["staged_twice"] == {"sqlstate": "23505", "stage_rows": 40}


def test_ride_id_of_another_day_leaves_both_days_as_they_were(cap: Any) -> None:
    s = cap["cross_day"]
    assert s["sqlstate"] == "23505"
    assert s["status"] == "staged"
    assert s["profile_rows"] == 0
    both = [live(1, "d1", 40, "480.00"), live(9, "d9", 40, "480.00")]
    assert s["rides_before"] == s["rides_after"] == both


def test_lasting_change_needs_four_overrides(cap: Any) -> None:
    assert cap["step_change"] == [["held", ["fare"], "published"]] * 4 + [["published", [], None]]


def test_offline_profile_reads_whole_versions(cap: Any) -> None:
    s = cap["offline"]
    first = ["d1", "2026-03-01", 40, 12.0]
    assert s["before"] == [first, ["d2", "2026-03-02", 40, 12.0], ["empty", "2026-03-03", 0, None]]
    # the read that began before the replacement committed returns the whole old version
    assert s["during_replacement"] == s["before"]
    assert s["after"] == [first, ["d2b", "2026-03-02", 40, 13.0], ["empty", "2026-03-03", 0, None]]


def test_repair_by_a_next_version_from_the_source(cap: Any) -> None:
    s = cap["repair"]
    assert s["old_id"] == "duplicate"
    assert s["held_replacement"] == "held"
    assert s["visible_while_held"] == live(2, "d2b", 40, "520.00")
    assert s["restored"] == "published"
    assert s["visible_after"] == live(2, "d2d", 40, "480.00")


def test_three_alerts(cap: Any) -> None:
    s = cap["alerts"]
    assert s["waiting_early"] == []
    assert s["waiting"] == [["2026-03-02", "held-day", "held"]]
    assert s["not_published"] == [["2026-03-02", "held"], ["2026-03-03", "no delivery"]]
    assert s["row_count_clean"] == []  # a published empty day: 0 stored, 0 now
    assert s["row_count_one_deleted"] == [["d1", 40, 39]]
    assert s["row_count_all_deleted"] == [["d1", 40, 0]]
    assert s["row_count_changed_value"] == []  # a changed value is not seen
    assert s["row_count_after_republish"] == []


def test_engine_statistics(cap: Any) -> None:
    # 10 missing zones in 320 published rides
    assert cap["null_frac"] == {"rides": 320, "zone_null_frac": 0.03125}


def test_cards_ran_exactly_as_the_file_holds_them(cap: Any) -> None:
    cards = pg.steps(CARDS)
    assert set(cap["ran"]) == set(cards)
    for name, out in cap["ran"].items():
        assert out["sql"] == cards[name], name
        assert "sqlstate" not in out, (name, out)
