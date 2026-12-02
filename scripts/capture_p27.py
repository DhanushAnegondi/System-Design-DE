"""P27 materialized datasets on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p27` writes data/patterns/p27/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch15/mutant-p27-<guard>.json.
Needs Docker; removes its container. Cases follow content/claims/p27.md.
"""

from sdde import cardrun, materialized


def main(mutate: bool = False) -> int:
    return cardrun.main(materialized.capture, "p27", materialized.GUARDS, mutate)
