"""P25 partitioning and bucketing on PostgreSQL 16 and PyIceberg.

`uv run python scripts/capture_patterns.py p25` writes data/patterns/p25/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch14/mutant-p25-<guard>.json.
Needs Docker; removes its container after each run. Cases follow content/claims/p25.md.
"""

from functools import partial

from sdde import partitions
from sdde import pgcapture as pg

OUT = pg.ROOT / "data" / "patterns" / "p25" / "captured" / "capture.json"


def main(mutate: bool = False) -> int:
    runs = (
        {pg.ROOT / "results" / "batch14" / f"mutant-p25-{g}.json": g for g in partitions.GUARDS}
        if mutate
        else {OUT: ""}
    )
    return max(pg.server(partial(partitions.capture, drop=g), out) for out, g in runs.items())
