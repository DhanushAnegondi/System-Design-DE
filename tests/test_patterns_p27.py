"""P27 materialized datasets, PostgreSQL 16. Expected values typed by hand from the fixture:
300 rides, 3 days, 100 rides and 1450 per day (fare 5 + n % 20); a day is [rides, revenue]."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import pgcapture as pg

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p27" / "captured" / "capture.json"
CARDS = ROOT / "sql" / "patterns" / "p27" / "cards.sql"
D1, D2, D3 = "2026-03-01", "2026-03-02", "2026-03-03"
OLD, NEW = [100, "1450.00"], [101, "1460.00"]
SEED = [[D1, *OLD], [D2, *OLD], [D3, *OLD]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_seed_and_engine(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["seed"] == {"rides": 300, "revenue": "4350.00", "summary": SEED}


def test_view_is_current_and_matview_is_stale_until_refresh(cap: Any) -> None:
    s = cap["stale"]
    assert (s["view"], s["matview"], s["matview_refreshed"]) == (NEW, OLD, NEW)


def test_readers_wait_for_plain_refresh_only(cap: Any) -> None:
    s = cap["readers"]
    assert s["plain"] == {"waiting": "relation", "read": NEW}
    assert s["concurrently"] == {"waiting": "finished", "read": OLD}
    assert s["second_refresh"] == "relation"


def test_concurrently_requirements_and_no_data(cap: Any) -> None:
    s = cap["requirements"]
    assert s["no_unique_index"] == "55000"
    assert s["partial_unique_index"] == "55000"
    assert s["read_with_no_data"] == "55000"
    assert s["concurrently_with_no_data"] == "0A000"
    assert s["after_plain_then_concurrently"] == OLD


def test_ride_committed_during_the_job_is_not_claimed_by_as_of(cap: Any) -> None:
    s = cap["mid_refresh"]
    assert s["reader_while_open"] == {"matview": OLD, "as_of_unchanged": True}
    assert s["first"] == OLD
    assert s["as_of_before_that_commit"] is True
    assert s["next"] == NEW


def test_second_refresh_job_waits_on_the_advisory_lock(cap: Any) -> None:
    s = cap["two_refresh_jobs"]
    assert s["waiting"] == "advisory"
    assert s["second_result"] == NEW


def test_as_of_never_moves_back_and_rolls_back(cap: Any) -> None:
    assert cap["older_job_commits_last"]["as_of_kept"] is True
    assert cap["refresh_rollback"] == {"matview": OLD, "as_of_unchanged": True}
    assert cap["refresh_empty_base"] == []


def test_marks_follow_each_change(cap: Any) -> None:
    s = cap["marks"]
    assert s["insert"] == {"marks": [D3], "summary": [[D1, *OLD], [D2, *OLD], [D3, *NEW]]}
    assert s["fare_update"] == {
        "marks": [D1, D1],
        "summary": [[D1, 100, "1470.00"], [D2, *OLD], [D3, *OLD]],
    }
    assert s["day_move"] == {
        "marks": [D1, D2],
        "summary": [[D1, 101, "1455.00"], [D2, 99, "1445.00"], [D3, *OLD]],
    }
    assert s["delete_day"]["marks"] == [D3] * 100
    assert s["delete_day"]["summary"] == [[D1, *OLD], [D2, *OLD]]


def test_quiet_run_still_advances_as_of(cap: Any) -> None:
    assert cap["quiet"]["seeded"] == {"summary": SEED, "as_of_advanced": True}
    assert cap["quiet"]["empty"] == {"summary": [], "as_of_advanced": True}


def test_abort_and_writers_around_the_claim(cap: Any) -> None:
    assert cap["abort"] == {"marks": 1, "d3": OLD, "as_of_unchanged": True}
    assert cap["writer_open"] == {
        "job_waiting": "finished",
        "first": OLD,
        "marks_left": 1,
        "next": NEW,
    }
    assert cap["writer_between"] == {"first": NEW, "marks_left": 1, "next": NEW, "marks_end": 0}


def test_two_incremental_jobs(cap: Any) -> None:
    s = cap["two_incremental_jobs"]
    assert s["waiting"] == "advisory"
    assert s["second_error"] is None
    assert s["d3"] == [102, "1470.00"]


def test_job_during_rebuild_waits_on_the_lock(cap: Any) -> None:
    s = cap["job_during_rebuild"]
    assert (s["waiting"], s["second_error"], s["d3"]) == ("advisory", None, NEW)


def test_unique_marks_shortcut_loses_a_change(cap: Any) -> None:
    s = cap["shortcut_unique_marks"]
    assert (s["summary"], s["base"], s["marks"]) == (NEW, [102, "1470.00"], 0)
    ok = cap["one_mark_per_change"]
    assert (ok["marks"], ok["next"]) == (1, [102, "1470.00"])


def test_compute_first_shortcut_loses_a_change(cap: Any) -> None:
    s = cap["shortcut_compute_first"]
    assert (s["summary"], s["base"], s["marks"]) == (OLD, NEW, 0)


def test_truncate(cap: Any) -> None:
    s = cap["truncate"]
    assert s["with_trigger"] == {"marks": [D1, D2, D3], "summary": []}
    assert s["without_trigger"]["marks"] == []
    assert s["without_trigger"]["summary"] == SEED
    assert [r[0] for r in s["without_trigger"]["compare"]] == [D1, D2, D3]
    assert s["during_job"] == {"waiting": "relation", "marks": [D1, D2, D3], "summary": []}


def test_compare_finds_unmarked_drift_only(cap: Any) -> None:
    s = cap["compare"]
    assert s["pending_change"] == []
    assert s["unmarked_insert"] == [[D3, *OLD, *NEW]]
    assert s["unmarked_day_delete"] == [[D1, *OLD, None, None]]
    assert s["after_rebuild"] == []


def test_rebuild_with_a_writer_open(cap: Any) -> None:
    assert cap["rebuild_writer_open"] == {
        "waiting": "finished",
        "first": OLD,
        "marks_left": 1,
        "next": NEW,
    }


def test_checks_card(cap: Any) -> None:
    ages, pending = cap["checks"]
    assert ages == ["day_revenue", "day_revenue_mv"]
    assert pending == 1


def test_cards_ran_exactly_as_the_file_holds_them(cap: Any) -> None:
    cards = pg.steps(CARDS)
    assert set(cap["ran"]) == set(cards)
    for name, out in cap["ran"].items():
        assert out["sql"] == cards[name], name
        assert "sqlstate" not in out, (name, out)
        if out["sql"].startswith("BEGIN"):
            assert out["sql"].startswith("BEGIN ISOLATION LEVEL READ COMMITTED;"), name
