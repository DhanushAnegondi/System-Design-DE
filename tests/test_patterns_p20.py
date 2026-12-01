"""P20 one runner or many, a simulation. Expected values typed from content/claims/p20.md."""

import json
import os
import re
import sqlite3
from pathlib import Path
from typing import Any

import pytest

from sdde import runners as r

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p20" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_estimates(cap: Any) -> None:
    assert cap["kind"] == "simulation"
    assert cap["backfill_90"] == {
        "1": {"minutes": 1080, "connections": 8},
        "4": {"minutes": 276, "connections": 32},
        "16": {"minutes": 72, "connections": 128},
    }
    assert cap["connection_budget"] == {"for_jobs": 40, "pool": 32, "runners": 4}
    assert cap["hourly"] == {
        "minutes_by_hours": {"1": 70, "2": 120, "3": 170},
        "behind_per_run": 10,
        "keeps_up_from_hours": 2,
        "keeps_up_at_60_per_hour": None,
    }
    assert cap["practice"] == {
        "1": {"runners": 4, "minutes": 75, "one_runner": 300},
        "2": {"runners": 3, "minutes": 100, "connections": 24},
    }


# case: (result, station count at the end of the named day, last_day, stored code version)
BALANCE = {
    "d1_before_its_file": ("not ready", 10, 0, 1),
    "d1": ("applied", 8, 1, 1),
    "d1_again": ("duplicate", 8, 1, 1),
    "d3_before_d2": ("out of order", 8, 1, 1),
    "d2": ("applied", 12, 2, 1),
    "d3": ("applied", 11, 3, 1),
    "d4_first_runner": ("applied", 13, 4, 1),
    "d4_second_runner": ("duplicate", 13, 4, 1),
    "d1_changed_input": ("conflict", 13, 4, 1),
    "rebuild_from_d1": ("applied", 14, 4, 1),
    "d5_crash": ("crashed", 14, 4, 1),
    "d5_rerun": ("applied", 15, 5, 1),
    "d6_code_2_before_rebuild": ("rebuild first", 15, 5, 1),
    "rebuild_code_2": ("applied", 15, 5, 2),
    "d6_code_1_after_rebuild": ("stale", 15, 5, 2),
    "d6_code_2": ("applied", 18, 6, 2),
}


@pytest.mark.parametrize("name", BALANCE)
def test_balance_fixed_input_rows(cap: Any, name: str) -> None:
    row = next(c for c in cap["balance"] if c["case"] == name)
    assert (row["result"], row["count"], row["last_day"], row["code"]) == BALANCE[name]


def test_rebuild_from_d1_replaces_every_day(cap: Any) -> None:
    assert cap["rebuilt_counts"] == {"1": 9, "2": 13, "3": 12, "4": 14}


@pytest.mark.parametrize("order", ("rebuild_first", "day_first"))
def test_a_rebuild_and_a_d7_run_give_the_same_counts(cap: Any, order: str) -> None:
    race = cap["race_d7"][order]
    assert (race["rebuild"], race["d7"]) == ("applied", "applied")
    assert (race["count_d6"], race["count_d7"]) == (20, 18)


def test_repair_of_an_unguarded_overlap(cap: Any) -> None:
    repair = cap["repair_overlap"]
    assert repair["unguarded"] == 16
    assert repair["wrong_before"] == {"2": [16, 12]}  # day: [stored, recomputed]
    assert repair["d2_rerun_before_rebuild"] == ["conflict", 16]
    assert (repair["rebuild_crash"], repair["count_after_crash"]) == ("crashed", 16)
    assert (repair["rebuild"], repair["count"], repair["wrong_after"]) == ("applied", 12, {})
    assert repair["d2_after"] == "duplicate"
    assert repair["two_rebuilds"] == ["applied", "applied", 12]
    # A day before the first wrong day has no stored input hash, so a rerun of it is held.
    assert repair["d1_after"] == "conflict"


def test_repair_of_bad_input(cap: Any) -> None:
    repair = cap["repair_bad_input"]
    assert repair["d5_without_file"] == "not ready"
    assert repair["d6_while_d5_waits"] == "out of order"
    assert repair["d5_crash"] == "crashed"
    assert repair["d5_two_runners"] == ["applied", "duplicate"]
    assert repair["d6_after"] == "applied"
    assert (repair["count_d5"], repair["count_d6"]) == (14, 17)  # 13 + 1, then + 3


# order: (old-code d5 retry, rerun of d5 with the new code)
@pytest.mark.parametrize(
    ("order", "old_run", "rerun"),
    (("rebuild_first", "stale", "applied"), ("day_first", "applied", "duplicate")),
)
def test_repair_of_bad_code_on_a_failed_day(cap: Any, order: str, old_run: str, rerun: str) -> None:
    race = cap["repair_bad_code"][order]
    assert (race["rebuild"], race["old_d5"], race["rerun_d5"]) == ("applied", old_run, rerun)
    assert (race["d5_computed_by"], race["code"]) == (2, 2)


def test_the_bad_code_rebuild_survives_a_crash(cap: Any) -> None:
    assert cap["repair_bad_code"]["crash"] == {
        "first": "crashed",
        "code_after_crash": 1,
        "retry": "applied",
        "code": 2,
    }


def test_rebuild_with_a_missing_file_changes_nothing(cap: Any) -> None:
    assert cap["rebuild_missing_file"] == {
        "result": "not ready",
        "counts": {"1": 8, "2": 12, "3": 11, "4": 13},
        "code": 1,
    }


def test_a_rebuild_with_a_lower_code_is_stale() -> None:
    db = r.Balance(files={1: -2}, code=2)
    assert r.drain(r.rebuild(db, 1, 1)) == "stale"
    assert (db.code, db.counts) == (2, {0: 10})


# case: (switch result, stored code, days whose balance does not match the movements)
SHADOW: dict[str, tuple[str, int, dict[str, list[int]]]] = {
    "days_applied_meanwhile": ("applied", 2, {}),
    "earlier_rebuild_moved_the_start": ("applied", 2, {}),
    "a_built_day_changed": ("applied", 2, {}),
    "newer_code_already_stored": ("aborted", 3, {}),
    "crash_then_retry": ("applied", 2, {}),
}


@pytest.mark.parametrize("name", SHADOW)
def test_shadow_rebuild_switch(cap: Any, name: str) -> None:
    row = cap["shadow"][name]
    assert (row["result"], row["code"], row["wrong"]) == SHADOW[name]
    assert row["hashes_match_files"] is True
    if row["result"] == "applied":
        assert row["rebuilt_by"] == [2]  # every day from the first built one


def test_an_old_code_run_racing_the_switch_is_refused(cap: Any) -> None:
    assert cap["shadow"]["race"] == ["applied", "stale"]


# case: (result, rows published)
DAY = {
    "no_file_yet_on_a_new_day": ("not ready", None),
    "code1_input1": ("applied", 5),
    "same_again": ("duplicate", 5),
    "input2": ("applied", 6),
    "older_input": ("stale", 6),
    "same_versions_other_content": ("conflict", 6),
    "higher_code_lower_input": ("stale", 6),
    "code_fix_backfill": ("applied", 6),
    "older_code_higher_input": ("stale", 6),
    "both_higher": ("applied", 8),
    "no_input_file": ("not ready", 8),
    "crash_before_commit": ("crashed", 8),
    "retry_after_crash": ("applied", 4),
    "quiet_day": ("applied", 0),
}


@pytest.mark.parametrize("name", DAY)
def test_day_load_fixed_input_rows(cap: Any, name: str) -> None:
    row = next(c for c in cap["day"] if c["case"] == name)
    assert (row["result"], row["rows"]) == DAY[name]


@pytest.mark.parametrize("order", ("newer_first", "older_first"))
def test_two_first_writers_of_a_new_day(cap: Any, order: str) -> None:
    race = cap["first_writers"][order]
    second = "stale" if order == "newer_first" else "applied"
    assert (race["first"], race["second"]) == ("applied", second)
    assert (race["versions"], race["rows"]) == ([1, 2], 6)


def test_a_retry_never_appends_to_partial_staging(cap: Any) -> None:
    assert cap["retry_staging"] == {
        "first_attempt": "crashed",
        "staged_by_first": 5,  # 5 of 8 partitions, one row each
        "published_after_crash": None,
        "retry": "applied",
        "rows": 8,
        "distinct_rows": 8,
        "staging_left": 1,  # only the dead attempt's own
        "rerun": "duplicate",
    }


def test_crashed_attempt_stays_open_until_the_sweep(cap: Any) -> None:
    # 5 of 8 partitions staged, then the sweep closes the attempt and removes them.
    assert cap["cleanup"]["crashed"] == {
        "open_before": ["run-1/1"],
        "rows_before": 5,
        "open_after": [],
        "rows_after": 0,
        "rows_after_a_late_write_and_sweep": 0,
    }


def test_cleanup_that_wins_the_lock_stops_a_living_attempt(cap: Any) -> None:
    assert cap["cleanup"]["cleanup_first"] == {
        "publish": "closed",
        "published_rows": None,
        "rows_left": 0,
    }


def test_publish_that_wins_the_lock_makes_cleanup_wait(cap: Any) -> None:
    assert cap["cleanup"]["publish_first"] == {
        "cleanup_waited": True,
        "publish": "applied",
        "published_rows": 8,
        "rows_left": 0,
    }


def test_every_publish_answer_closes_its_attempt(cap: Any) -> None:
    # (answer, open attempts left, staged rows left) after each publish.
    assert cap["cleanup"]["answers"] == [
        ["applied", 0, 0],
        ["duplicate", 0, 0],
        ["stale", 0, 0],
        ["conflict", 0, 0],
        ["applied", 0, 0],  # an empty day: an attempt row, no staging rows
    ]


def test_a_part_sent_twice_does_not_double_its_rows(cap: Any) -> None:
    assert cap["cleanup"]["part_sent_twice"] == {"publish": "applied", "published_rows": 8}


def test_balance_two_runners_report_one_apply(cap: Any) -> None:
    assert cap["two_runners_d4"] == ["applied", "duplicate"]


PAGE = ROOT / "site" / "src" / "content" / "concepts" / "concurrency-limits.mdx"

# s1 starts at 10; d1 -2 = 8, d2 +4 = 12. d3 is not applied yet (last_day 2).
RIGHT = [("s1", 1, 8), ("s1", 2, 12)]


@pytest.mark.parametrize(
    ("stored", "found"),
    (
        (RIGHT, []),
        ([("s1", 1, 10), ("s1", 2, 12)], [("s1", 1, 10, 8, "changed")]),
        ([("s1", 1, None), ("s1", 2, 12)], [("s1", 1, None, 8, "changed")]),
        ([("s1", 2, 12)], [("s1", 1, None, 8, "missing")]),
        (RIGHT + [("surplus", 1, 3)], [("surplus", 1, 3, None, "extra")]),
        (RIGHT + [("s1", 3, 11)], [("s1", 3, 11, None, "extra")]),
    ),
    ids=("right", "changed", "null count", "missing", "extra station", "extra day"),
)
def test_the_printed_recount_query(stored: list[Any], found: list[Any]) -> None:
    """The query as the page prints it, run in SQLite (FULL JOIN and IS DISTINCT FROM included)."""
    (query,) = re.findall(r'<CodeCard lang="sql"[^>]*>\{`(.*?)`\}', PAGE.read_text("utf-8"), re.S)
    db = sqlite3.connect(":memory:")
    db.executescript(
        "CREATE TABLE opening(station_id, bikes);"
        "CREATE TABLE calendar(ride_day);"
        "CREATE TABLE job_state(last_day);"
        "CREATE TABLE movements(station_id, ride_day, net);"
        "CREATE TABLE balances(station_id, ride_day, bikes, PRIMARY KEY (station_id, ride_day));"
        "INSERT INTO opening VALUES ('s1', 10);"
        "INSERT INTO calendar VALUES (1), (2), (3);"
        "INSERT INTO job_state VALUES (2);"
        "INSERT INTO movements VALUES ('s1', 1, -2), ('s1', 2, 4), ('s1', 3, -1);"
    )
    db.executemany("INSERT INTO balances VALUES (?, ?, ?)", stored)
    assert db.execute(query).fetchall() == found
