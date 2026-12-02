"""P15 sessionization: the rules as pure functions (a simulation), the fixed input, and the runner
of the batch SQL in sql/patterns/p15/."""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p15"
Q = pg.steps(SQL / "steps.sql")
GAP = 10  # minutes; this many or more after the previous event starts a new session
Delivery = tuple[str, str, str]  # event ID, rider, "HH:MM"
Row = list[Any]  # [rider, start, end, events]

BATCH_1: list[Delivery] = [
    ("e1", "u1", "09:00"),
    ("e2", "u1", "09:04"),
    ("e3", "u1", "09:22"),
    ("e4", "u1", "09:28"),
    ("e6", "u2", "10:00"),
    ("e7", "u2", "10:10"),
]
E5: Delivery = ("e5", "u1", "09:13")  # batch 2: late
E5_OTHER_TIME: Delivery = ("e5", "u1", "09:17")
REPEATS: list[Delivery] = [
    ("e1", "u1", "09:00"),
    ("e1", "u1", "09:00"),
    ("e2", "u1", "09:05"),
    ("e2", "u1", "09:07"),
]
PRACTICE: list[list[Delivery]] = [
    [
        ("p1", "u9", "12:00"),
        ("p2", "u9", "12:08"),
        ("p3", "u9", "12:30"),
        ("p4", "u9", "12:35"),
    ],
    [("p5", "u9", "12:19")],
    [("p6", "u9", "12:14")],
]


def minutes(at: str) -> int:
    return int(at[:2]) * 60 + int(at[3:])


def clock(value: int) -> str:
    return f"{value // 60:02d}:{value % 60:02d}"


def sessionize(events: list[tuple[str, str, int]], more_than: bool = False) -> list[Row]:
    """(event ID, rider, minute) rows to [rider, start, end, events], by time then event ID."""
    out: list[list[Any]] = []
    for _, rider, at in sorted(events, key=lambda e: (e[1], e[2], e[0])):
        if out and out[-1][0] == rider:
            quiet = at - out[-1][2]
            if not (quiet > GAP if more_than else quiet >= GAP):
                out[-1][2], out[-1][3] = at, out[-1][3] + 1
                continue
        out.append([rider, at, at, 1])
    return out


def day_check(
    events: list[tuple[str, str, int]], visits: list[Row], rider: str, day: int
) -> tuple[int, int]:
    """(events in visits, different events stored) for one rider and day. Times are minutes from
    one origin; visits are as `sessionize` returns them."""
    first, last = day * 24 * 60, (day + 1) * 24 * 60 - 1
    hit = [v for v in visits if v[0] == rider and v[2] >= first and v[1] <= last]
    # Both sides cover one stretch: the day, widened to every visit with any time in it.
    first, last = min([first, *(v[1] for v in hit)]), max([last, *(v[2] for v in hit)])
    stored = {e for e, r, at in events if r == rider and first <= at <= last}
    return sum(v[3] for v in hit), len(stored)


@dataclass
class Store:
    """What the database holds, in memory."""

    events: dict[str, tuple[str, int]] = field(default_factory=dict[str, tuple[str, int]])
    sessions: dict[tuple[str, int], tuple[int, int]] = field(
        default_factory=dict[tuple[str, int], tuple[int, int]]
    )  # (rider, start) -> (end, events)
    held: set[Delivery] = field(default_factory=set[Delivery])

    def rows(self) -> list[Row]:
        return [
            [rider, clock(start), clock(end), n]
            for (rider, start), (end, n) in sorted(self.sessions.items())
        ]

    def count(self, rider: str) -> int:
        return sum(found == rider for found, _ in self.events.values())

    def copy(self) -> "Store":
        return Store(dict(self.events), dict(self.sessions), set(self.held))


def run(
    store: Store,
    batch: list[Delivery] | None = None,
    erase: str | None = None,
    mode: str = "replace",
    more_than: bool = False,
    before_insert: Callable[[], None] = lambda: None,
) -> list[list[str]]:
    """One run. Works on a copy and swaps it in at the end, so a failure leaves the store as it was.

    `mode` is "replace", or one of two wrong ways: "upsert_only" (no delete) and "new_only".
    Returns the [rider, start] of every session it deleted.
    """
    work = store.copy()
    changed: list[tuple[str, int]] = []
    for event_id, rider, at in sorted(batch or [], key=lambda d: (d[0], d[2])):
        new = (rider, minutes(at))
        if event_id not in work.events:
            work.events[event_id] = new
            changed.append(new)
        elif work.events[event_id] != new:
            work.held.add((event_id, rider, at))
    if erase:
        changed.append(work.events.pop(erase))
    deleted: list[list[str]] = []
    for rider in sorted({r for r, _ in changed}):
        times = [at for r, at in changed if r == rider]
        first, last = min(times), max(times)
        hit = [
            (start, end)
            for (r, start), (end, _) in work.sessions.items()
            if r == rider and end > first - GAP and start < last + GAP
        ]
        if mode != "new_only":
            first = min([first, *(start for start, _ in hit)])
            last = max([last, *(end for _, end in hit)])
        if mode == "replace":
            for key in sorted(k for k in work.sessions if k[0] == rider and first <= k[1] <= last):
                del work.sessions[key]
                deleted.append([rider, clock(key[1])])
        before_insert()
        inside = [
            (event_id, r, at)
            for event_id, (r, at) in work.events.items()
            if r == rider and first <= at <= last
        ]
        for _, start, end, n in sessionize(inside, more_than):
            work.sessions[(rider, start)] = (end, n)
    store.events, store.sessions, store.held = work.events, work.sessions, work.held
    return deleted


def heartbeat() -> dict[str, int]:
    """A client that sends one event every 5 minutes for a day."""
    every = 5
    events = [(f"h{n:03d}", "u3", n * every) for n in range(24 * 60 // every)]
    return {"every_minutes": every, "events": len(events), "sessions": len(sessionize(events))}


def estimate() -> dict[str, int]:
    """Assumed: 1,000 events a second, 200 bytes each, 20 minutes kept, 50,000 open sessions."""
    raw, running = 1_000 * 20 * 60 * 200, 50_000 * 200
    return {
        "raw_bytes": raw,
        "running_bytes": running,
        "ten_times_raw_bytes": raw * 10,
        "ten_times_running_bytes": running * 10,
    }
