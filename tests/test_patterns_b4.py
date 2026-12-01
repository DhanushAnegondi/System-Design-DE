"""B4 transformation steps: the committed PostgreSQL 16 capture.

Expected values are typed by hand from the eight rows in content/claims/b4.md.
B4_CAPTURE=<file> points the tests at a mutated capture.
"""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "b4" / "captured" / "capture.json"

HARBOUR = ["s1", "Harbour", 1, "4.00"]
MARKET = ["s2", "Market", 2, "11.00"]
UNKNOWN = ["unknown", "unknown", 1, "2.00"]
REJECTS = [[2, "r2", "not a number"], [7, "r6", "below zero"], [8, "r7", "no fare"]]
MAIN = {"totals": [HARBOUR, MARKET, UNKNOWN], "rejects": REJECTS, "held": []}
# Seeded before every case, so a load that does nothing cannot pass as a published or kept one.
OLD = {
    "totals": [["s1", "Harbour", 9, "99.00"]],
    "rejects": [[99, "old", "old reason"]],
    "held": [["old-ride", "s1", "9.00"]],
}
HILL_7 = ["s3", "Hill", 1, "7.00"]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("B4_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def counts(raw: int, rejected: int, passed: int, repeats: int, held: int, accepted: int) -> Any:
    return [[raw, rejected, passed, repeats, held, accepted]]


def test_main_counts_reasons_and_totals(cap: Any) -> None:
    run = cap["main"]
    assert run["error"] is None
    assert run["counts"] == counts(8, 3, 5, 1, 0, 4)
    assert [r[0] for r in run["checked"] if r[2]] == [2, 7, 8]
    assert run["accepted"] == [
        ["r1", "s1", "4.00"],
        ["r3", "s2", "6.00"],
        ["r4", "s2", "5.00"],
        ["r5", "s9", "2.00"],
    ]
    assert run["join"] == [[4, "17.00", 4, "17.00"]]
    assert run["after"] == MAIN


def test_a_naive_cast_stops_on_the_comma(cap: Any) -> None:
    assert cap["naive_cast"] == {
        "sqlstate": "22P02",
        "message": 'invalid input syntax for type numeric: "3,00"',
    }


def test_nan_passes_the_naive_rule_and_is_rejected_by_name(cap: Any) -> None:
    case = cap["nan_fare"]
    assert case["nan_at_least_zero"] == [[True]]
    assert case["naive_sum"] == [["s1", 2, "NaN"]]
    assert case["run"]["error"] is None
    assert case["run"]["after"] == MAIN | {"rejects": [*REJECTS, [9, "r8", "NaN"]]}


def test_extra_decimals_are_rounded(cap: Any) -> None:
    case = cap["rounding"]
    assert case["cast"] == [["4.01"]]
    assert case["run"]["after"]["totals"] == [
        HARBOUR,
        MARKET,
        ["s3", "Hill", 1, "4.01"],
        UNKNOWN,
    ]


def test_two_contents_of_one_ride_are_both_held(cap: Any) -> None:
    run = cap["conflict"]
    assert run["counts"] == counts(9, 3, 6, 1, 2, 3)
    assert run["after"] == {
        "totals": [MARKET, UNKNOWN],
        "rejects": REJECTS,
        "held": [["r1", "s1", "4.00"], ["r1", "s1", "9.00"]],
    }


def test_an_inner_join_loses_a_ride(cap: Any) -> None:
    assert cap["inner_join"] == [[3, "15.00"]]


def test_a_doubled_station_stops_the_load(cap: Any) -> None:
    run = cap["duplicate_station"]
    assert run["join"] == [[4, "17.00", 6, "28.00"]]
    assert run["error"] == {
        "sqlstate": "P0001",
        "message": "join changed the row count: 4 in, 6 out",
    }
    assert run["after"] == OLD


def test_a_rerun_gives_the_same_three_tables(cap: Any) -> None:
    first, second = cap["rerun"]
    assert (first["error"], second["error"]) == (None, None)
    assert first["after"] == second["after"] == MAIN


def test_a_crash_before_commit_keeps_the_old_tables(cap: Any) -> None:
    case = cap["crash_before_commit"]
    assert case["uncommitted_seen_by_writer"] == MAIN
    assert case["commit_failed"] is True
    assert case["after"] == OLD


def test_a_failed_check_publishes_nothing(cap: Any) -> None:
    run = cap["failed_check"]
    assert run["uncommitted_seen_by_writer"] == MAIN
    assert run["error"] == {"sqlstate": "P0001", "message": "forced check failure"}
    assert run["after"] == OLD


def test_a_second_writer_waits_for_the_lock(cap: Any) -> None:
    case = cap["second_writer"]
    assert case["waiting"] == [["Lock", "advisory"]]
    assert (case["first"]["error"], case["second"]["error"]) == (None, None)
    assert case["after"] == MAIN


def test_a_row_arriving_mid_load_waits_for_the_next_run(cap: Any) -> None:
    case = cap["late_row_mid_load"]
    assert case["first"]["counts"] == counts(8, 3, 5, 1, 0, 4)
    assert case["first"]["after"] == MAIN
    assert case["next"]["counts"] == counts(9, 3, 6, 1, 0, 5)
    assert case["next"]["after"]["totals"] == [HARBOUR, MARKET, HILL_7, UNKNOWN]


def test_a_late_attempt_reads_after_it_gets_the_lock(cap: Any) -> None:
    case = cap["late_attempt"]
    assert case["waiting"] == [["Lock", "advisory"]]
    assert (case["first"]["error"], case["second"]["error"]) == (None, None)
    assert case["first"]["day_totals"] == [HARBOUR, MARKET, UNKNOWN]
    assert case["second"]["counts"] == counts(9, 3, 6, 1, 0, 5)
    assert case["after"]["totals"] == [HARBOUR, MARKET, HILL_7, UNKNOWN]


def test_an_empty_day_stops_the_load(cap: Any) -> None:
    case = cap["empty_day"]
    assert case["sum_and_naive_check"] == [[None, None]]
    assert case["run"]["error"] == {"sqlstate": "P0001", "message": "empty day"}
    assert case["run"]["after"] == OLD


def test_no_accepted_rides_stops_the_load(cap: Any) -> None:
    """One ride sent with two fares: nothing is rejected, both rows are held, none accepted."""
    run = cap["all_held"]
    assert run["counts"] == counts(2, 0, 2, 0, 2, 0)
    assert run["error"] == {"sqlstate": "P0001", "message": "no accepted rides"}
    assert run["after"] == OLD


def test_the_joined_rows_carry_the_station_of_each_ride(cap: Any) -> None:
    assert cap["main"]["joined"] == [
        ["r1", "Harbour", "4.00"],
        ["r3", "Market", "6.00"],
        ["r4", "Market", "5.00"],
        ["r5", "unknown", "2.00"],
    ]


@pytest.mark.parametrize("bad", [0, 50])
def test_up_to_half_rejected_publishes(cap: Any, bad: int) -> None:
    run = cap["reject_limit"][str(bad)]
    good = 100 - bad
    assert run["error"] is None
    assert run["after"] == {
        "totals": [["s1", "Harbour", good, f"{good}.00"]],
        "rejects": [[n, f"x{n}", "below zero"] for n in range(1, bad + 1)],
        "held": [],
    }


@pytest.mark.parametrize("bad", [51, 100])
def test_over_half_rejected_stops(cap: Any, bad: int) -> None:
    run = cap["reject_limit"][str(bad)]
    assert run["error"] == {"sqlstate": "P0001", "message": f"too many rejects: {bad} of 100"}
    assert run["after"] == OLD


def test_the_capture_matches_the_committed_sql(cap: Any) -> None:
    files = {
        p.name: p.read_text(encoding="utf-8") for p in (ROOT / "sql/patterns/b4").glob("*.sql")
    }
    assert files
    assert cap["sql"] == files
    assert cap["server_version"].startswith("16.")
