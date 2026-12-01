"""P12 enrichment joins: a simulation of the documented behaviour, not captured from Flink.

`uv run python scripts/capture_patterns.py p12` (add `--mutate` to make the temporal join take
the latest price and write results/batch10/mutant-p12.json). No Docker, no randomness. Writes
data/patterns/p12/captured/capture.json. Input: the practice tables of content/claims/p12.md.
"""

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

from sdde import enrich

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p12" / "captured" / "capture.json"
DAY, NEXT = "2026-11-26", "2026-11-27"
PRICES = [
    {"zone": "north", "valid_from": f"{DAY} 00:00", "cents_per_minute": 20},
    {"zone": "north", "valid_from": f"{DAY} 12:00", "cents_per_minute": 25},
]
RIDES = [
    {"ride": ride, "zone": zone, "minutes": 10, "ended": f"{DAY} {end}", "handled": f"{DAY} {at}"}
    for ride, zone, end, at in (
        ("r1", "north", "11:50", "11:50"),
        ("r2", "north", "11:58", "12:02"),
        ("r3", "north", "12:05", "12:05"),
        ("r4", "east", "12:06", "12:06"),
    )
]
PAYMENTS = [
    {"ride": ride, "at": f"{DAY} {at}"}
    for ride, at in (("r1", "11:52"), ("r2", "12:08"), ("r3", "12:20"))
]

Join = Callable[[list[dict[str, Any]], list[dict[str, Any]]], list[dict[str, Any]]]


def latest(rides: list[dict[str, Any]], prices: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The mutation: the temporal join takes the latest version, whenever the ride ended."""
    return enrich.temporal([r | {"ended": "9999-12-31 23:59"} for r in rides], prices)


def capture(temporal: Join) -> dict[str, Any]:
    replayed = [r | {"handled": f"{NEXT} 09:00"} for r in RIDES]

    def both(rides: list[dict[str, Any]]) -> dict[str, Any]:
        return {
            "static": enrich.joined(lambda: enrich.lookup(rides, PRICES)),
            "temporal": enrich.joined(lambda: temporal(rides, PRICES)),
        }

    return (
        {"kind": "simulation", "prices": PRICES, "rides": RIDES, "payments": PAYMENTS}
        | both(RIDES)
        | {
            "replay": {"handled": f"{NEXT} 09:00"} | both(replayed),
            "interval": enrich.interval(RIDES, PAYMENTS),
            "estimate": enrich.estimate(),
        }
    )


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "batch10" / "mutant-p12.json" if mutate else OUT
    result = capture(latest if mutate else enrich.temporal)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
