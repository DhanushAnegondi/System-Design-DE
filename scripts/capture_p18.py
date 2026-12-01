"""P18 fan-in: a simulation of our own rules. No engine is run.

`uv run python scripts/capture_patterns.py p18` writes data/patterns/p18/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch12/mutant-p18-<guard>.json.
No Docker, no randomness. Input: the fixed arrivals of content/claims/p18.md.
"""

import json
from pathlib import Path
from typing import Any

from sdde import fanin as f
from sdde.fence import GUARDS

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p18" / "captured" / "capture.json"


def capture(drop: str = "") -> dict[str, Any]:
    return (
        {
            "kind": "simulation",
            "rides": f.RIDES,
            "arrivals": f.ARRIVALS,
            "deadline": f.DEADLINE,
        }
        | f.waiting_rules()
        | {
            "cases": f.cases(drop),
            "zone_slot": f.zone_slot(drop),
            "race": f.race(drop),
            "practice": f.practice(drop),
            "estimate": f.estimate(),
        }
    )


def main(mutate: bool = False) -> int:
    runs = (
        {ROOT / "results" / "batch12" / f"mutant-p18-{g}.json": g for g in GUARDS}
        if mutate
        else {OUT: ""}
    )
    for out, drop in runs.items():
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(capture(drop), indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
