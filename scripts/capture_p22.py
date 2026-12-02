"""P22 anonymize or pseudonymize on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p22` writes data/patterns/p22/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch13/mutant-p22-<guard>.json.
Needs Docker; removes its container after each run. Cases follow content/claims/p22.md.
"""

from functools import partial

from sdde import pgcapture as pg
from sdde import pseudonym

OUT = pg.ROOT / "data" / "patterns" / "p22" / "captured" / "capture.json"


def main(mutate: bool = False) -> int:
    runs = (
        {pg.ROOT / "results" / "batch13" / f"mutant-p22-{g}.json": g for g in pseudonym.GUARDS}
        if mutate
        else {OUT: ""}
    )
    return max(pg.server(partial(pseudonym.capture, drop=g), out) for out, g in runs.items())
