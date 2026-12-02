"""P20 one runner or many: a simulation of our own rules. No scheduler or database is run.

`uv run python scripts/capture_patterns.py p20` writes data/patterns/p20/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch13/mutant-p20-<guard>.json.
No Docker, no randomness. Input: the fixed cases of content/claims/p20.md.
"""

import json
from pathlib import Path
from typing import Any

from sdde import runners as r

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p20" / "captured" / "capture.json"


def capture(drop: str = "") -> dict[str, Any]:
    return {
        "kind": "simulation",
        **r.estimates(),
        **r.balance_cases(drop),
        "race_d7": r.race_d7(drop),
        "repair_overlap": r.repair_overlap(drop),
        "repair_bad_input": r.repair_bad_input(drop),
        "repair_bad_code": r.repair_bad_code(drop),
        "rebuild_missing_file": r.rebuild_missing_file(drop),
        "shadow": r.shadow_cases(drop),
        "day": r.day_cases(drop),
        "first_writers": r.first_writers(drop),
        "retry_staging": r.retry_staging(drop),
        **r.cleanup_cases(drop),
    }


def main(mutate: bool = False) -> int:
    runs = (
        {ROOT / "results" / "batch13" / f"mutant-p20-{g}.json": g for g in r.GUARDS}
        if mutate
        else {OUT: ""}
    )
    for out, drop in runs.items():
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(capture(drop), indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
