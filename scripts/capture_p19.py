"""P19 fan-out: a simulation of our own rules. No engine is run.

`uv run python scripts/capture_patterns.py p19` writes data/patterns/p19/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch12/mutant-p19-<guard>.json.
No Docker, no randomness. Input: the fixed night of content/claims/p19.md.
"""

import json
from pathlib import Path
from typing import Any

from sdde import fanout as f

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p19" / "captured" / "capture.json"


def capture(drop: str = "") -> dict[str, Any]:
    return {
        "kind": "simulation",
        "manifest": f.MANIFEST,
        "cases": f.cases(drop),
        "crash": f.crash(drop),
        "race_slot": f.race_slot(drop),
        "race_joins": f.race_joins(drop),
    } | f.timings()


def main(mutate: bool = False) -> int:
    runs = (
        {ROOT / "results" / "batch12" / f"mutant-p19-{g}.json": g for g in f.GUARDS}
        if mutate
        else {OUT: ""}
    )
    for out, drop in runs.items():
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(capture(drop), indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
