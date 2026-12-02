"""P31 skew and late data detection on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p31` writes data/patterns/p31/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch16/mutant-p31-<guard>.json.
Needs Docker; removes its container. Cases follow content/claims/p31.md.
"""

from sdde import cardrun, skew


def main(mutate: bool = False) -> int:
    return cardrun.main(skew.capture, "p31", skew.GUARDS, mutate, "batch16")
