"""P16: the receiver's sequence check on PostgreSQL, and the labelled packing simulations."""

from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p16"
Q = pg.steps(SQL / "steps.sql")
Event = tuple[str, int, str]  # bike, sequence number, status

# The sender's outbox of the practice, oldest first.
OUTBOX: list[Event] = [
    ("b1", 1, "unlocked"),
    ("b2", 1, "unlocked"),
    ("b1", 2, "locked"),
    ("b3", 1, "unlocked"),
    ("b1", 3, "repair"),
    ("b2", 2, "locked"),
]


def receive(conn: pg.Conn, event: Event, place: tuple[str, int, int]) -> str:
    """One transaction: apply only a higher number; otherwise say what the event was."""
    row = dict(zip(("bike_id", "seq", "status"), event, strict=True))
    row |= dict(zip(("topic", "partition", "offset"), place, strict=True))
    with conn.transaction():
        if pg.query(conn, Q["apply_if_newer"], row):
            return "applied"
        seq, status = pg.query(conn, Q["read_stored"], row)[0]
        if event[1] < seq:
            return "stale"
        if event[2] == status:
            return "duplicate"
        pg.query(conn, Q["hold"], row)
        return "conflict"


def naive(
    events: list[Event], size: int, fails_first: set[tuple[str, int]]
) -> tuple[list[list[Event]], list[Event]]:
    """Simulation: cut the list into requests, send them all, then resend what failed."""
    requests = [events[i : i + size] for i in range(0, len(events), size)]
    stored = [e for request in requests for e in request if e[:2] not in fails_first]
    failed = [e for e in events if e[:2] in fails_first]
    if failed:
        requests.append(failed)
        stored += failed
    return requests, stored


def one_per_key(
    events: list[Event], size: int, fails_first: set[tuple[str, int]]
) -> tuple[list[list[Event]], list[Event]]:
    """Simulation: each request takes at most the oldest unsent event of each key."""
    unsent, failing = list(events), set(fails_first)
    requests: list[list[Event]] = []
    stored: list[Event] = []
    while unsent:
        heads: dict[str, Event] = {}
        for event in unsent:
            heads.setdefault(event[0], event)
        request = list(heads.values())[:size]
        requests.append(request)
        for event in request:
            if event[:2] in failing:
                failing.remove(event[:2])  # stays first for its key
            else:
                stored.append(event)
                unsent.remove(event)
    return requests, stored


def last_wins(events: list[Event]) -> dict[str, tuple[int, str]]:
    return {bike: (seq, status) for bike, seq, status in events}


def next_only(events: list[Event]) -> list[dict[str, Any]]:
    """Simulation, one key: apply only the next number and hold the rest until the gap fills."""
    stored, held = 0, set[int]()
    steps: list[dict[str, Any]] = []
    for _, seq, _ in events:
        held.add(seq)
        applied: list[int] = []
        while stored + 1 in held:
            stored += 1
            held.remove(stored)
            applied.append(stored)
        steps.append({"arrived": seq, "applied": applied, "held": sorted(held)})
    return steps


def estimate() -> dict[str, int]:
    """Assumed: 20 ms a request, one in flight, 500 records a request, a key at 200 events a s."""
    requests = 1_000 // 20
    return {
        "requests_per_second": requests,
        "records_per_second": 500 * requests,
        "hot_key_backlog_per_second": 200 - requests,
    }
