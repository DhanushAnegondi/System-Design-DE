"""M6 computed example. Expected rows are the claim sheet's worked answers, typed by hand."""

import json
import os
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from sdde import layers

ROOT = Path(__file__).resolve().parents[1]
COMPUTED = ROOT / "data" / "modeling" / "layers" / "computed" / "computed.json"

# per set: silver {ride: (version, station key, fare)}, other places by message, totals, total
SIX = (
    {"r1": (2, "ST-01", "2.00"), "r3": (1, "unknown", "4.00"), "r4": (1, "ST-02", "1.50")},
    {"quarantine": ["m3"], "repeats": ["m2"], "replaced": ["m1"], "held": []},
    {"ST-01": "2.00", "ST-02": "1.50", "unknown": "4.00"},
    "7.50",
)
EIGHT = (
    {**SIX[0], "r2": (2, "ST-02", "3.00")},
    {"quarantine": ["m3"], "repeats": ["m2", "m8"], "replaced": ["m1"], "held": []},
    {"ST-01": "2.00", "ST-02": "4.50", "unknown": "4.00"},
    "10.50",
)
NINE = (
    {ride: row for ride, row in EIGHT[0].items() if ride != "r4"},
    {"quarantine": ["m3"], "repeats": ["m2", "m8"], "replaced": ["m1"], "held": ["m5", "m9"]},
    {"ST-01": "2.00", "ST-02": "3.00", "unknown": "4.00"},
    "9.00",
)
EXPECTED = {"six": (SIX, 6), "eight": (EIGHT, 8), "nine": (NINE, 9)}


@pytest.fixture(scope="module")
def computed() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", COMPUTED)).read_text(encoding="utf-8"))


def silver(result: Any) -> dict[str, tuple[int, str, str]]:
    assert result["silver"]
    return {r["ride"]: (r["version"], r["station_key"], r["fare"]) for r in result["silver"]}


def places(result: Any) -> dict[str, list[str]]:
    return {
        "quarantine": sorted(r["message"] for r in result["quarantine"]),
        **{name: sorted(result[name]) for name in ("repeats", "replaced", "held")},
    }


@pytest.mark.parametrize("name", EXPECTED)
def test_rows_places_and_totals(computed: Any, name: str) -> None:
    (rows, others, totals, total), count = EXPECTED[name]
    result = computed["runs"][name]
    assert silver(result) == rows
    assert places(result) == others
    assert (result["totals"], result["total"]) == (totals, total)
    assert len(computed["bronze"][name]) == count
    assert sum(result["counts"].values()) == count
    assert result["counts"] == {"silver": len(rows)} | {k: len(v) for k, v in others.items()}


@pytest.mark.parametrize("name", EXPECTED)
def test_arrival_order_and_a_second_run_change_nothing(computed: Any, name: str) -> None:
    bronze = computed["bronze"][name]
    first = layers.rebuild(bronze)
    assert layers.rebuild(bronze) == first
    back = layers.rebuild(bronze[::-1])
    # Which of two identical copies is called the repeat may differ, so compare per ride and count.
    assert silver(back) == silver(first) == EXPECTED[name][0][0]
    assert (back["totals"], back["total"], back["counts"]) == (
        first["totals"],
        first["total"],
        first["counts"],
    )


def test_adding_up_bronze_is_wrong(computed: Any) -> None:
    assert computed["bronze_sum_of_readable_fares"] == "12.50"


def test_last_arrival_wins_gets_station_one_wrong(computed: Any) -> None:
    last = computed["last_arrival_eight"]
    assert last["totals"] == {"ST-01": "2.50", "ST-02": "4.50", "unknown": "4.00"}
    assert last["total"] == "11.00"


def test_an_unreadable_correction_leaves_the_older_good_version() -> None:
    good = {"message": "a", "ride": "r9", "version": 1, "station": "ST-01", "fare": "2.50"}
    bad = good | {"message": "b", "version": 2, "fare": "3,00"}
    result = layers.rebuild([good, bad])
    assert silver(result) == {"r9": (1, "ST-01", "2.50")}
    assert [r["message"] for r in result["quarantine"]] == ["b"]


def test_a_later_version_releases_a_held_ride() -> None:
    nine = layers.messages(9)
    two = {"message": "m10", "ride": "r4", "version": 2, "station": "ST-02", "fare": "1.75"}
    result = layers.rebuild([*nine, two])
    assert silver(result)["r4"] == (2, "ST-02", "1.75")
    assert result["held"] == [] and {"m5", "m9"} <= set(result["replaced"])


def test_estimate(computed: Any) -> None:
    assert computed["estimate"] == {
        "bronze_bytes_a_day": 600_000_000,
        "silver_bytes_a_day": 200_000_000,
    }


def test_the_committed_file_is_what_the_code_computes(computed: Any) -> None:
    for name, count in (("six", 6), ("eight", 8), ("nine", 9)):
        assert computed["bronze"][name] == layers.messages(count)
        assert computed["runs"][name] == layers.rebuild(layers.messages(count))
    assert Decimal(computed["runs"]["six"]["total"]) == Decimal("7.50")
    assert computed["label"] == "worked example, computed, not a run"
