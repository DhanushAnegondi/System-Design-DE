"""P12 enrichment joins, a simulation. Expected values typed by hand from the practice tables."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import enrich

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p12" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def costs(rows: list[dict[str, Any]]) -> dict[str, int | None]:
    assert rows
    return {row["ride"]: row["cents"] for row in rows}


def test_static_uses_the_price_when_handled(cap: Any) -> None:
    assert cap["kind"] == "simulation"
    assert costs(cap["static"]["left"]) == {"r1": 200, "r2": 250, "r3": 250, "r4": None}
    assert cap["static"]["total"] == 700


def test_temporal_uses_the_price_at_ride_end(cap: Any) -> None:
    assert costs(cap["temporal"]["left"]) == {"r1": 200, "r2": 200, "r3": 250, "r4": None}
    assert cap["temporal"]["total"] == 650


def test_replay_next_day(cap: Any) -> None:
    replay = cap["replay"]
    assert costs(replay["static"]["left"]) == {"r1": 250, "r2": 250, "r3": 250, "r4": None}
    assert costs(replay["temporal"]["left"]) == {"r1": 200, "r2": 200, "r3": 250, "r4": None}
    assert (replay["static"]["total"], replay["temporal"]["total"]) == (750, 650)


def test_interval_both_ends_included(cap: Any) -> None:
    assert cap["interval"] == [["r1", "11:52"], ["r2", "12:08"]]
    ride = [{"ride": "r", "ended": "2026-11-26 11:58"}]
    for at, found in (("11:57", 0), ("11:58", 1), ("12:08", 1), ("12:09", 0)):
        paid = [{"ride": "r", "at": f"2026-11-26 {at}"}]
        assert len(enrich.interval(ride, paid)) == found, at


def test_inner_drops_the_unpriced_ride(cap: Any) -> None:
    for kind in ("static", "temporal"):
        assert list(costs(cap[kind]["inner"])) == ["r1", "r2", "r3"]
        assert list(costs(cap[kind]["left"])) == ["r1", "r2", "r3", "r4"]


def test_version_counts_from_its_time() -> None:
    prices = [
        {"zone": "north", "valid_from": "2026-11-26 00:00", "cents_per_minute": 20},
        {"zone": "north", "valid_from": "2026-11-26 12:00", "cents_per_minute": 25},
    ]
    assert enrich.price_at(prices, "north", "2026-11-26 11:59") == 20
    assert enrich.price_at(prices, "north", "2026-11-26 12:00") == 25
    assert enrich.price_at(prices, "north", "2026-11-25 23:59") is None


def test_estimate() -> None:
    assert enrich.estimate() == {
        "rows_day": 8_640_000,
        "bytes_day": 1_728_000_000,
        "rows_10_minutes": 60_000,
        "bytes_10_minutes": 12_000_000,
    }
