"""P14 local and distributed aggregation: a simulation of the arithmetic. No engine is run.

`uv run python scripts/capture_patterns.py p14` (add `--mutate` to merge averages by averaging and
write results/batch11/mutant-p14.json). No Docker, no randomness. Writes
data/patterns/p14/captured/capture.json. Input: the fixed rides of content/claims/p14.md.
"""

import json
from pathlib import Path
from typing import Any

from sdde import aggregate as a

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p14" / "captured" / "capture.json"


def at_a(*rides: tuple[int, str]) -> list[a.Ride]:
    return [{"station": "A", "fare_cents": fare, "rider": rider} for fare, rider in rides]


def at(*stations: str) -> list[a.Ride]:
    return [{"station": station} for station in stations]


RIDES: a.Partitions = {
    "p1": at_a((100, "u1"), (100, "u2"), (100, "u3")) + at("B", "C"),
    "p2": at_a((200, "u1"), (200, "u4")) + at("B", "B", "C"),
    "p3": at_a((100, "u1"), (100, "u2"), (100, "u5"), (100, "u5")) + at("B"),
}


def capture(merge: a.Merge) -> dict[str, Any]:
    return {
        "kind": "simulation",
        "input": RIDES,
        "raw": a.raw_shuffle(RIDES),
        "local": a.local_then_final(RIDES),
        "by_station": a.already_partitioned(a.by_station(RIDES)),
        "average": a.average(RIDES, merge),
        "distinct": a.distinct(RIDES),
        "split": a.split(RIDES),
        "estimate": a.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "batch11" / "mutant-p14.json" if mutate else OUT
    result = capture(a.average_of_averages if mutate else a.sum_and_count)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
