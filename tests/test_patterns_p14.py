"""P14 local and distributed aggregation, a simulation. Expected values typed by hand per station
from the fifteen rides of content/claims/p14.md."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p14" / "captured" / "capture.json"
COUNTS = {"A": 9, "B": 4, "C": 2}


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_input_is_the_fifteen_rides(cap: Any) -> None:
    assert cap["kind"] == "simulation"
    stations = {name: [r["station"] for r in rows] for name, rows in cap["input"].items()}
    assert stations == {
        "p1": ["A", "A", "A", "B", "C"],
        "p2": ["A", "A", "B", "B", "C"],
        "p3": ["A", "A", "A", "A", "B"],
    }


def test_raw_rows_all_cross(cap: Any) -> None:
    assert cap["raw"]["rows_crossing"] == 15
    assert cap["raw"]["counts"] == COUNTS


def test_sub_totals_cross_instead(cap: Any) -> None:
    local = cap["local"]
    assert local["rows_crossing"] == 8
    assert local["crossing"] == [
        ["p1", "A", 3], ["p1", "B", 1], ["p1", "C", 1],
        ["p2", "A", 2], ["p2", "B", 2], ["p2", "C", 1],
        ["p3", "A", 4], ["p3", "B", 1],
    ]  # fmt: skip
    assert local["counts"] == COUNTS


def test_nothing_crosses_when_split_by_station(cap: Any) -> None:
    assert cap["by_station"]["rows_crossing"] == 0
    assert cap["by_station"]["counts"] == COUNTS


def test_average_of_averages_is_wrong(cap: Any) -> None:
    average = cap["average"]
    assert (average["sum_cents"], average["count"]) == (1100, 9)
    assert average["partition_averages"] == [100.0, 200.0, 100.0]
    assert average["merged"] == 122.2
    assert average["average_of_averages"] == 133.3


def test_adding_distinct_counts_is_wrong(cap: Any) -> None:
    distinct = cap["distinct"]
    assert distinct["per_partition"] == [3, 2, 3]
    assert distinct["summed"] == 8
    assert distinct["true"] == 5


def test_two_level_split(cap: Any) -> None:
    split = cap["split"]
    # Even riders u2, u4 hold 3 rows; odd riders u1, u3, u5 hold 6.
    assert split["by_rider"] == {"counts": [3, 6], "distinct": [2, 3], "count": 9, "riders": 5}
    assert split["by_position"] == {"counts": [5, 4], "distinct": [5, 3], "count": 9, "riders": 8}


def test_estimate(cap: Any) -> None:
    assert cap["estimate"] == {
        "raw_bytes": 100_000_000_000,
        "local_rows_bound": 5_000_000,
        "local_bytes_bound": 500_000_000,
        "rider_rows_bound": 1_000_000_000,
        "bytes_per_partition_of_200": 500_000_000,
        "partitions_at_64_mb": 1562.5,
    }
