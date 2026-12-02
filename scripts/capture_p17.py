"""P17 job sequencing: a simulation of our own rules. No engine is run.

`uv run python scripts/capture_patterns.py p17` writes data/patterns/p17/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch12/mutant-p17-<guard>.json.
No Docker, no randomness. Input: the fixed cases of content/claims/p17.md.
"""

import json
from pathlib import Path
from typing import Any

from sdde import sequencing as s

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p17" / "captured" / "capture.json"
MUTANTS = ("fence", "version", "content", "compare", "fix")


def capture(drop: str = "") -> dict[str, Any]:
    return {
        "kind": "simulation",
        "minutes": s.MINUTES,
        "failures": s.failures(),
        "cases": s.cases(drop),
        "race": s.race(drop),
        "fix": s.fix_rerun(drop),
        "mail": s.mail_cases(),
        "estimate": s.estimate(),
    }


def main(mutate: bool = False) -> int:
    runs = (
        {ROOT / "results" / "batch12" / f"mutant-p17-{g}.json": g for g in MUTANTS}
        if mutate
        else {OUT: ""}
    )
    for out, drop in runs.items():
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(capture(drop), indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
