"""P23 row and column access on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p23` writes data/patterns/p23/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch14/mutant-p23-<guard>.json.
Needs Docker; removes its container after each run. Cases follow content/claims/p23.md.
"""

from functools import partial

from sdde import pgcapture as pg
from sdde import rowaccess

OUT = pg.ROOT / "data" / "patterns" / "p23" / "captured" / "capture.json"


def main(mutate: bool = False) -> int:
    runs = (
        {pg.ROOT / "results" / "batch14" / f"mutant-p23-{g}.json": g for g in rowaccess.GUARDS}
        if mutate
        else {OUT: ""}
    )
    return max(pg.server(partial(rowaccess.capture, drop=g), out) for out, g in runs.items())
