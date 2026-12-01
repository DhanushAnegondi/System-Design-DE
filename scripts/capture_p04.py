"""P04 circuit breaker: a simulation of our own rules, not captured from a real system.

`uv run python scripts/capture_patterns.py p04` (add `--mutate` to leave a failed trial call
half-open and write results/batch9/mutant-p04.json). No Docker, no randomness. Writes
data/patterns/p04/captured/capture.json.
"""

import json
from pathlib import Path
from typing import Any

from sdde import breaker

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p04" / "captured" / "capture.json"


class StaysHalfOpen(breaker.Breaker):
    """The mutation: a failure in half-open does not open the breaker again."""

    def record(self, now: int, ok: bool) -> None:
        if ok or self.state != "half-open":
            super().record(now, ok)


def capture(kind: type[breaker.Breaker]) -> dict[str, Any]:
    def run(down_from: int, down_to: int, policies: tuple[str, ...], end: int = 300) -> Any:
        return {
            "down_from": down_from,
            "down_to": down_to,
        } | {p: breaker.simulate(p, down_from, down_to, end, kind) for p in policies}

    return {
        "kind": "simulation",
        "rules": {
            "threshold": 3,
            "open_for": 60,
            "close_after": 2,
            "tick": 10,
            "failed_call_seconds": 3,
        },
        "a": run(60, 200, ("none", "retry", "breaker")),
        "b": run(60, 150, ("none", "breaker")),
        "practice": run(20, 90, ("none", "breaker"), end=200),
        "estimate": breaker.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "batch9" / "mutant-p04.json" if mutate else OUT
    result = capture(StaysHalfOpen if mutate else breaker.Breaker)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()}")
    return 0
