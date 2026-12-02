"""P19 fan-out, a simulation. Expected values typed by hand from content/claims/p19.md."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import fanout as f

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p19" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


# case: (result, published rides, zones loaded, zones quarantined)
CASES = {
    "first_run": ("applied", 8, 2, 1),
    "z1_again": ("duplicate", 8, 2, 1),
    "z2_v2": ("applied", 9, 2, 1),
    "z2_v1_after": ("stale", 9, 2, 1),
    "z2_v2_other_content": ("conflict", 9, 2, 1),
    "z9_not_in_manifest": ("refused", 9, 2, 1),
    "z1_older_attempt": ("stale", 9, 2, 1),
    "join_retry": ("duplicate", 9, 2, 1),
    # The repair the page teaches: the quarantined file read again under version 1 is held.
    "z3_same_version_now_readable": ("conflict", 9, 2, 1),
    "z3_replayed_v2": ("applied", 11, 3, 0),
    "join_older_attempt": ("stale", 11, 3, 0),
}


@pytest.mark.parametrize("name", CASES)
def test_fixed_input_rows(cap: Any, name: str) -> None:
    assert cap["kind"] == "simulation"
    row = next(c for c in cap["cases"] if c["case"] == name)
    assert (row["result"], row["rides"], row["loaded"], row["quarantined"]) == CASES[name]


def test_crash_before_commit_leaves_no_slot_and_no_publish(cap: Any) -> None:
    assert cap["crash"] == {"item": "crashed", "z1_slot": None, "join": "waiting", "rides": None}


def test_a_slot_that_changes_under_the_join_is_not_missed(cap: Any) -> None:
    race = cap["race_slot"]
    assert (race["join_read"], race["join_commit"], race["join_reread"]) == (
        "applied",
        "lost",
        "applied",
    )
    assert race["rides"] == 9  # z1 5 + z2 version 2 with 4


def test_a_duplicate_verdict_is_lost_when_a_slot_changes_before_commit() -> None:
    day = "2026-11-26"
    table, _ = f.first_night("", day)
    key = f"facts/{day}"
    attempt = table.claim(key)
    pending = table.prepare(key, attempt, *f.read_slots(table, day))
    assert pending.verdict == "duplicate"
    f.item(table, day, "z2", 2, 4)
    assert table.commit(pending) == "lost"
    assert f.join(table, day, attempt) == "applied"
    assert f.published(table, day)["rides"] == 9  # z1 5 + z2 version 2 with 4


def test_two_joins_the_slower_one_loses(cap: Any) -> None:
    race = cap["race_joins"]
    assert (race["a_read"], race["b"], race["a_commit"], race["a_reread"]) == (
        "applied",
        "applied",
        "lost",
        "stale",
    )
    assert race["rides"] == 9


def test_two_hundred_zones(cap: Any) -> None:
    assert cap["minutes_by_concurrency"] == {"1": 600, "16": 39, "128": 6}


def test_two_thousand_zones(cap: Any) -> None:
    assert cap["batched"] == {
        "items": 2000,
        "over_default_map_length": True,
        "tasks": 200,
        "minutes_per_task": 30,
        "batched_minutes_at_16": 390,
        "unbatched_minutes_at_16": 375,
    }


def test_practice_one_big_file(cap: Any) -> None:
    assert cap["practice"] == {"lower_bound": 40, "big_first": 40, "big_last": 72}


def test_spare_connections(cap: Any) -> None:
    assert cap["spare_connections_at_16"] == 4
