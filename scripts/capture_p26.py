"""P26 sorting and metadata pruning on PyIceberg 0.12.0 and pyarrow. No engine server, no Docker.

`uv run python scripts/capture_patterns.py p26` writes data/patterns/p26/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch15/mutant-p26-<guard>.json.
Cases follow content/claims/p26.md.
"""

import json
from pathlib import Path

from sdde import pruning

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p26" / "captured" / "capture.json"


def main(mutate: bool = False) -> int:
    runs = (
        {ROOT / "results" / "batch15" / f"mutant-p26-{g}.json": g for g in pruning.GUARDS}
        if mutate
        else {OUT: ""}
    )
    for out, guard in runs.items():
        out.parent.mkdir(parents=True, exist_ok=True)
        text = json.dumps(pruning.capture(guard), indent=1) + "\n"
        out.write_text(text, encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
