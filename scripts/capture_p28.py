"""P28 constraints at write on PostgreSQL 16, delta-rs and PyIceberg.

`uv run python scripts/capture_patterns.py p28` writes data/patterns/p28/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch15/mutant-p28-<guard>.json.
Needs Docker; removes its container. Cases follow content/claims/p28.md.
"""

from sdde import cardrun, constraints


def main(mutate: bool = False) -> int:
    return cardrun.main(constraints.capture, "p28", constraints.GUARDS, mutate)
