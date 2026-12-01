"""P04 circuit breaker: our rules as three states, with time passed in. A simulation."""

from typing import Any


class Breaker:
    """closed, open, half-open. Opens after `threshold` failures in a row."""

    def __init__(self, threshold: int = 3, open_for: int = 60, close_after: int = 2) -> None:
        self.threshold, self.open_for, self.close_after = threshold, open_for, close_after
        self.state = "closed"
        self.failures = 0
        self.successes = 0
        self.open_until: int | None = None

    def allow(self, now: int) -> bool:
        if self.state == "open":
            assert self.open_until is not None
            if now < self.open_until:
                return False
            self.state, self.successes = "half-open", 0
        return True

    def record(self, now: int, ok: bool) -> None:
        """The outcome of a call that was allowed; `now` is the calling tick."""
        if not ok:
            self.failures += 1
            if self.state == "half-open" or self.failures >= self.threshold:
                self.open(now)
            return
        self.failures = 0
        if self.state == "half-open":
            self.successes += 1
            if self.successes >= self.close_after:
                self.state, self.open_until = "closed", None

    def open(self, now: int) -> None:
        self.state, self.open_until = "open", now + self.open_for


def simulate(
    policy: str,
    down_from: int,
    down_to: int,
    end: int = 300,
    breaker: type[Breaker] = Breaker,
) -> dict[str, Any]:
    """One worker, a call every 10 seconds. policy: none, retry (3 attempts) or breaker.

    A call fails when down_from <= t < down_to, and each failed call costs 3 assumed seconds.
    The cursor is the time of the last good tick; it moves only on success.
    """
    guard = breaker() if policy == "breaker" else None
    attempts = 3 if policy == "retry" else 1
    cursor: int | None = None
    sent = failed = refused = 0
    ticks: list[dict[str, Any]] = []
    for t in range(0, end, 10):
        read_from, action = cursor, "refused"
        if guard is None or guard.allow(t):
            ok = not down_from <= t < down_to
            tries = 1 if ok else attempts
            sent += tries
            failed += 0 if ok else tries
            action = "ok" if ok else "failed"
            cursor = t if ok else cursor
            if guard:
                guard.record(t, ok)
        else:
            refused += 1
        tick: dict[str, Any] = {"t": t, "action": action, "read_from": read_from, "cursor": cursor}
        if guard:
            tick |= {"state": guard.state, "open_until": guard.open_until}
        ticks.append(tick)
    return {
        "policy": policy,
        "sent": sent,
        "failed": failed,
        "refused": refused,
        "wait_seconds": failed * 3,
        "first_ok_after_recovery": next(
            x["t"] for x in ticks if x["action"] == "ok" and x["t"] >= down_to
        ),
        "ticks": ticks,
    }


def estimate() -> dict[str, int]:
    """Assumed: 50 workers calling one after another, threshold 3."""
    return {"separate_failing_calls": 50 * 3, "shared_failing_calls": 3}
