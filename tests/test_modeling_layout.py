"""M7 PostgreSQL 16 capture. Expected rows follow the seed rule, worked by hand.

Ride i (0 to 359): month i // 30 + 1, k = i % 30 + 1, day (k - 1) % 28 + 1, time 08:k,
member i % 36 + 1, station i % 8 + 1, fare 2.00 + 0.50 * (i % 5), ride ID r001 to r360.
Members 1-18 are annual, 19-30 monthly, 31-36 casual.
"""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import layout

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "layout" / "captured" / "capture.json"
LAYOUTS = ("plain", "monthly", "monthly_indexed")
JUNE = ["2026_06"]
ALL = [f"2026_{m:02d}" for m in range(1, 13)]
JUNE_BY_PLAN = [["annual", 12, "34.50"], ["casual", 6, "19.00"], ["monthly", 12, "36.50"]]
MEMBER_7 = [
    ["r331", "2026-12-01 08:01:00", "2.00"],
    ["r295", "2026-10-25 08:25:00", "4.00"],
    ["r259", "2026-09-19 08:19:00", "3.50"],
    ["r223", "2026-08-13 08:13:00", "3.00"],
    ["r187", "2026-07-07 08:07:00", "2.50"],
]
ROWS = {
    "W1": [[5, 1]],
    "W2": JUNE_BY_PLAN,
    "W2f": JUNE_BY_PLAN,
    "W2d": JUNE_BY_PLAN,
    "W3": MEMBER_7,
    "W4": [[station, 45] for station in range(1, 9)],
}
JULY = [["r900", 2, "2026-07-01 00:05:00", "3.00"]]
# step: (outcome, fct_ride rows for the ID, ride_key row)
LOADER: list[tuple[str, str, list[Any], list[Any]]] = [
    ("v1", "written", [["r900", 1, "2026-06-30 23:55:00", "3.00"]], [1, False]),
    ("v2_moves_to_july", "written", JULY, [2, False]),
    ("v2_again", "duplicate", JULY, [2, False]),
    ("v2_other_fare", "conflict", JULY, [2, False]),
    ("v1_old", "stale", JULY, [2, False]),
    ("v3_delete", "written", [], [3, True]),
    ("v2_after_delete", "stale", [], [3, True]),
    ("v4_rolled_back", "rolled back", [], [3, True]),
]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_seed_rule() -> None:
    rides = layout.rides()
    assert len(rides) == 360
    assert [r["ride_id"] for r in rides if str(r["date_key"]) == "2026-06-15"] == ["r165"]
    assert [r["started_at"] for r in rides] == sorted(r["started_at"] for r in rides)
    per_member = {m: sum(r["member_key"] == m for r in rides) for m in range(1, 37)}
    assert set(per_member.values()) == {10}


@pytest.mark.parametrize("query", ROWS)
def test_same_rows_in_every_layout(cap: Any, query: str) -> None:
    for name in LAYOUTS:
        assert cap["queries"][query]["layouts"][name]["rows"] == ROWS[query], (query, name)


def test_which_partitions_each_plan_names(cap: Any) -> None:
    def named(query: str, name: str) -> list[str]:
        return cap["queries"][query]["layouts"][name]["partitions"]

    for name in ("monthly", "monthly_indexed"):
        assert named("W1", name) == JUNE
        assert named("W2", name) == JUNE
        assert named("W2f", name) == ALL
        assert named("W2d", name) == ALL
        assert named("W3", name) == ALL
        assert named("W4", name) == ALL
    assert all(named(query, "plain") == [] for query in ROWS)


def test_every_plan_records_its_text_and_buffers(cap: Any) -> None:
    for query in ROWS:
        for name in LAYOUTS:
            seen = cap["queries"][query]["layouts"][name]
            assert seen["buffers"] > 0 and seen["explain"], (query, name)
            assert not any("actual time" in line for line in seen["explain"]), (query, name)


def test_a_date_with_no_partition_is_refused(cap: Any) -> None:
    assert cap["no_partition"]["sqlstate"] == "23514"
    assert "no partition" in cap["no_partition"]["error"]


def test_the_partitioned_key_lets_one_ride_id_in_twice(cap: Any) -> None:
    assert cap["duplicate_id"]["plain"]["sqlstate"] == "23505"
    assert cap["duplicate_id"]["monthly"]["rows_for_id"] == 2


@pytest.mark.parametrize("step", range(len(LOADER)), ids=[s[0] for s in LOADER])
def test_loader_step(cap: Any, step: int) -> None:
    name, outcome, rows, key = LOADER[step]
    seen = cap["loader"][step]
    assert (seen["step"], seen["outcome"]) == (name, outcome)
    assert seen["fct_rows"] == rows
    assert seen["key"] == key


def test_practice_facts(cap: Any) -> None:
    assert cap["practice"] == {
        "between_keeps_09_00_on_the_30th": False,
        "range_keeps_09_00_on_the_30th": True,
        "cutoff_24_months_before_2026_11_27": "2024-11-27",
    }


def test_estimate(cap: Any) -> None:
    assert cap["estimate"] == {
        "bytes_a_day": 200_000_000,
        "bytes_a_30_day_month": 6_000_000_000,
        "bytes_a_year": 73_000_000_000,
        "daily_station_partitions_a_year": 182_500,
        "bytes_a_daily_station_partition": 400_000,
    }
