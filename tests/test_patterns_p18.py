"""P18 fan-in, a simulation. Expected values typed by hand from content/claims/p18.md."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p18" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def published(rows: Any) -> list[tuple[str, int, int, bool]]:
    return [(r["at"], r["rides"], r["zones"], r["complete"]) for r in rows]


def test_three_ways_to_wait(cap: Any) -> None:
    assert cap["kind"] == "simulation"
    assert published(cap["wait_for_all"]) == [("07:40", 100, 4, True)]
    # 40 + 30 + 20 = 90 at the deadline, west's 10 later.
    assert published(cap["partial_at_deadline"]) == [
        ("07:00", 90, 3, False),
        ("07:40", 100, 4, True),
    ]
    assert published(cap["first_one"]) == [("06:10", 20, 1, False)]


@pytest.mark.parametrize(
    ("name", "result", "rides", "zones"),
    [
        ("retry_of_0740", "duplicate", 100, 4),
        ("replayed_0700_attempt", "stale", 100, 4),
        ("strict_subset_new_attempt", "stale", 100, 4),
        ("lower_attempt_same_set", "stale", 100, 4),
        ("west_v2", "applied", 102, 4),
        ("west_v1_after_v2", "stale", 102, 4),
        ("west_v2_other_content", "conflict", 102, 4),
        ("crash_before_commit_0740", "crashed", 90, 3),
        ("incomparable_same_size", "conflict", 90, 3),
        ("incomparable_smaller", "conflict", 90, 3),
    ],
)
def test_publish_cases(cap: Any, name: str, result: str, rides: int, zones: int) -> None:
    row = next(c for c in cap["cases"] if c["case"] == name)
    assert (row["result"], row["rides"], row["zones"]) == (result, rides, zones)


def test_an_older_attempt_of_one_zone_is_refused(cap: Any) -> None:
    slot = cap["zone_slot"]
    assert (slot["attempt_2"], slot["attempt_1_after"], slot["rides"]) == ("applied", "stale", 10)


def test_a_zone_resent_with_other_rows_is_held_at_its_own_slot(cap: Any) -> None:
    # Same version, 11 rides instead of 10: held, and the last good 10 stays ready.
    assert cap["zone_slot"]["same_version_other_rows"] == "conflict"
    assert cap["zone_slot"]["rides"] == 10


def test_two_writers_the_slower_partial_one_loses(cap: Any) -> None:
    race = cap["race"]
    assert (race["a_read"], race["b"], race["a_commit"], race["a_reread"]) == (
        "applied",
        "applied",
        "lost",
        "stale",
    )
    assert (race["rides"], race["zones"]) == (100, 4)


def test_practice(cap: Any) -> None:
    practice = cap["practice"]
    assert practice["eligible_after"] == {
        "all_success": None,
        "one_success": "01:05",
        "one_failed": "01:30",
        "all_done": "02:40",
    }
    assert [(p["at"], p["zones"], p["complete"]) for p in practice["publishes"]] == [
        ("02:00", ["east", "north", "south"], False),
        ("02:40", ["east", "north", "south", "west"], False),
        ("03:00", ["central", "east", "north", "south", "west"], True),
    ]
    assert practice["retry_of_0200_at_0250"] == "stale"


def test_late_input_estimate(cap: Any) -> None:
    got = [(e["inputs"], e["all_on_time_percent"], e["late_days"]) for e in cap["estimate"]["days"]]
    assert got == [(4, 96.1, 14), (20, 81.8, 66), (100, 36.6, 231)]
    assert cap["estimate"]["joins_for_250_inputs"] == {"first_level": 3, "final": 1}
