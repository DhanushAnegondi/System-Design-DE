"""P29 profiling observers on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p29` writes data/patterns/p29/captured/capture.json.
`--mutate` removes one guard at a time and writes results/batch16/mutant-p29-<guard>.json.
Needs Docker; removes its container. Cases follow content/claims/p29.md.
"""

from sdde import cardrun, profiling


def main(mutate: bool = False) -> int:
    return cardrun.main(profiling.capture, "p29", profiling.GUARDS, mutate, "batch16")
