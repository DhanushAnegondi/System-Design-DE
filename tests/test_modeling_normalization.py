"""M1 capture. Expected values are worked by hand from the seed rule: 220 rides, ST-11 has the
first two, the other 218 cycle ST-01..ST-10 (ST-01..08 get 22, ST-09 and ST-10 get 21), the fare
is 1.00 + 0.25 x station number, zones hold stations 1-4, 5-8, 9-12, and ride R-0220 (ST-08) is
open."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "normalization" / "captured" / "capture.json"

# Z-1: 22 x (1.25+1.50+1.75+2.00). Z-2: 22 x (2.25+2.50+2.75+3.00) less the open 3.00.
# Z-3: 21 x (3.25+3.50) plus 2 x 3.75.
REVENUE = [["Z-1", 88, "143.00"], ["Z-2", 87, "228.00"], ["Z-3", 44, "149.25"]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_server_and_row_counts(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["row_counts"] == {
        "plans": 3,
        "zones": 3,
        "stations": 12,
        "members": 40,
        "bikes": 25,
        "rides": 220,
        "ride_sheet": 220,
    }


def test_update_anomaly(cap: Any) -> None:
    q = cap["queries"]["update_anomaly"]
    assert q["before"]["rows"] == [
        ["R-0001", "ST-11", "Tanner Yard"],
        ["R-0002", "ST-11", "Tanner Yard"],
    ]
    assert q["update"]["row_count"] == 1
    assert q["after"]["rows"] == [
        ["R-0001", "ST-11", "Tanner Gate"],
        ["R-0002", "ST-11", "Tanner Yard"],
    ]


def test_insert_gap(cap: Any) -> None:
    q = cap["queries"]["insert_gap"]
    assert (q["sheet"]["sqlstate"], q["sheet"]["column"]) == ("23502", "ride_id")
    assert q["source"]["row_count"] == 1
    assert q["check"]["rows"] == [["ST-13", "Ferry Steps", 0]]


def test_delete_loss(cap: Any) -> None:
    q = cap["queries"]["delete_loss"]
    assert q["before"]["rows"] == [["M-039", 1, 1]]  # member, rows in sheet, rows in members
    assert q["delete"]["row_count"] == 1
    assert q["after"]["rows"] == [["M-039", 0, 1]]


def test_restrict(cap: Any) -> None:
    q = cap["queries"]["restrict"]
    assert q["referenced"]["sqlstate"] == "23503"
    assert q["unreferenced"]["row_count"] == 1


def test_rename_rowcount(cap: Any) -> None:
    q = cap["queries"]["rename_rowcount"]
    assert (q["sheet"]["row_count"], q["stations"]["row_count"]) == (2, 1)


def test_revenue_by_zone(cap: Any) -> None:
    q = cap["queries"]
    assert q["revenue_3nf"]["rows"] == REVENUE
    assert q["revenue_flat"]["rows"] == REVENUE
    assert q["revenue_diff"]["rows"] == []


def test_planted_cases(cap: Any) -> None:
    assert cap["queries"]["planted"]["rows"] == [
        ["member_without_ride", "M-040"],
        ["open_ride", "R-0220"],
        ["same_name_two_zones", "Mill Square"],
        ["station_without_ride", "ST-12"],
    ]


def test_nothing_changed_by_negative_cases(cap: Any) -> None:
    assert len(cap["baseline"]["before"]["ride_sheet"]) == 220
    assert cap["baseline"]["after"] == cap["baseline"]["before"]


def test_dim_station_load_walk(cap: Any) -> None:
    walk = cap["load_walk"]
    first = walk["first_run"]
    assert len(first["rows"]) == 12
    assert first["rows"][0] == ["ST-01", "Harbor Gate", "Z-1", "Harbour", True]
    assert first["rows"][5] == ["ST-06", "Mill Square", "Z-2", "Old town", True]
    assert walk["rerun"]["rows"] == first["rows"]
    assert walk["conflicting_duplicate"]["sqlstate"] == "23505"
    # Crash after step 1: the renamed source value is not in the copy; the rerun puts it there.
    assert walk["crash"]["rows"] == first["rows"]
    assert walk["crash_rerun"]["rows"][0][1] == "Harbour Gate"
    gone = walk["source_delete"]["rows"][11]
    assert gone == ["ST-12", "Quarry Lane", "Z-3", "Hillside", False]
    assert walk["added_again"]["rows"][11] == ["ST-12", "Hill Top", "Z-1", "Harbour", True]
    assert len(walk["added_again"]["rows"]) == 12
    for case in ("first_run", "rerun", "crash_rerun", "source_delete", "added_again"):
        assert walk[case]["checks"] == {"missing_or_extra": [], "dead_in_source": [], "stale": []}


def test_ride_sheet_is_built_once(cap: Any) -> None:
    once = cap["sheet_build"]
    assert once["second_insert"]["sqlstate"] == "23505"
    assert once["rows_after_second"] == 220
    assert once["failed_insert"]["sqlstate"] == "23502"
    assert once["rows_after_failed"] == 0


def test_ride_checks(cap: Any) -> None:
    q = cap["queries"]["ride_checks"]
    assert q["open_ride"]["row_count"] == 1
    assert q["missing_fare"]["sqlstate"] == "23514"
    assert q["ends_at_start"]["sqlstate"] == "23514"


def test_label_join_counts_shared_name_twice(cap: Any) -> None:
    """ST-02 (Z-1, fare 1.50) and ST-06 (Z-2, fare 2.50) are both Mill Square, 22 rides each."""
    assert cap["queries"]["name_join"]["rows"] == [
        ["Z-1", 110, "198.00"],  # 143.00 + 22 x 2.50
        ["Z-2", 109, "261.00"],  # 228.00 + 22 x 1.50
        ["Z-3", 44, "149.25"],
    ]
    assert cap["queries"]["name_join_repeats"]["rows"] == [[44, "R-0004"]]
