"""A1 Parquet inside on PyArrow. No engine server, no Docker.

`uv run python scripts/capture_patterns.py a1` writes data/patterns/a1/captured/capture.json.
`--mutate` removes one guard and writes results/batch20/mutant-a1-<guard>.json.
Cases follow content/claims/a1.md.
"""

import json
from pathlib import Path

from sdde import parquet_inside

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "a1" / "captured" / "capture.json"


def main(mutate: bool = False) -> int:
    runs = (
        {ROOT / "results" / "batch20" / f"mutant-a1-{g}.json": g for g in parquet_inside.GUARDS}
        if mutate
        else {OUT: ""}
    )
    for out, guard in runs.items():
        out.parent.mkdir(parents=True, exist_ok=True)
        text = json.dumps(parquet_inside.capture(guard), indent=1) + "\n"
        out.write_text(text, encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
