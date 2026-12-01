"""P20 one runner or many, a simulation of content/claims/p20.md. No scheduler or database runs.

A transaction is a generator that pauses before its lock ("start") and between check and write
("locked"), so a test can put a second writer in either gap. It shows the rule, not that a database
implementation is race free. `drop` removes one guard, for the mutation runs.
"""

from collections.abc import Generator, Iterable
from dataclasses import dataclass, field
from math import ceil
from typing import Any

from sdde.fanout import makespan

GUARDS = (
    "lock",
    "applied-day",
    "code",
    "early-read",
    "ready",
    "rebuild-ready",
    "zero-days",
    "shadow-code",
    "shadow-start",
    "shadow-hash",
    "day-version",
    "day-content",
    "day-ready",
    "day-lock",
    "staging",
    "staging-unique",
    "attempt-closed",
)

Txn = Generator[str, None, str]


def drain(txn: Txn) -> str:
    try:
        while True:
            next(txn)
    except StopIteration as done:
        return done.value


def until(txn: Txn, *points: str) -> str | None:
    """Step to the first of the points. The result instead, if the transaction ended first."""
    try:
        while next(txn) not in points:
            pass
    except StopIteration as done:
        return done.value
    return None


def interleave(first: Txn, second: Txn, first_stops: str = "locked") -> tuple[str, str]:
    """`first` stops at its point, `second` gets as far as it can, then both finish."""
    a = until(first, first_stops)
    b = until(second, "locked", "waiting")
    a = a or drain(first)
    return a, b or drain(second)


@dataclass
class Locks:
    held: set[str] = field(default_factory=set[str])

    def take(self, name: str) -> Generator[str, None, None]:
        while name in self.held:
            yield "waiting"
        self.held.add(name)


# Balance job (claims 15 and 16): one station, one state row, one stored input hash per applied day.


@dataclass
class Balance:
    """`files` holds a day only once all its movement files arrived. The net movement stands
    for the content hash of those files. `counts[0]` is the immutable opening balance."""

    files: dict[int, int]
    counts: dict[int, int] = field(default_factory=lambda: {0: 10})
    hashes: dict[int, int] = field(default_factory=dict[int, int])
    by: dict[int, int] = field(default_factory=dict[int, int])  # day: code that computed it
    last_day: int = 0
    code: int = 1
    drop: str = ""
    locks: Locks = field(default_factory=Locks)

    def lock(self) -> Generator[str, None, None]:
        if self.drop != "lock":
            yield from self.locks.take("state")


def run_day(db: Balance, day: int, code: int, crash: bool = False) -> Txn:
    yield "start"
    yield from db.lock()
    try:
        move = db.files.get(day)
        if move is None:
            if db.drop != "ready":
                return "not ready"
            move = 0
        if db.drop != "code" and code != db.code:
            return "stale" if code < db.code else "rebuild first"
        again = day <= db.last_day
        if again and db.drop != "applied-day":
            return "duplicate" if db.hashes.get(day) == move else "conflict"
        if day > db.last_day + 1:
            return "out of order"
        count = db.counts[day if again else day - 1] + move
        yield "locked"
        if crash:
            return "crashed"  # nothing was committed
        db.counts[day], db.hashes[day], db.by[day] = count, move, code
        db.last_day = max(db.last_day, day)
        return "applied"
    finally:
        db.locks.held.discard("state")


def recompute(db: Balance, days: Iterable[int], previous: int) -> dict[int, int]:
    out: dict[int, int] = {}
    for day in days:
        previous = out[day] = previous + db.files.get(day, 0)
    return out


def rebuild(db: Balance, first_bad: int, code: int, crash: bool = False) -> Txn:
    early = db.last_day
    yield "start"
    yield from db.lock()
    try:
        if db.drop != "code" and code < db.code:
            return "stale"
        last = early if db.drop == "early-read" else db.last_day
        days = range(first_bad, last + 1)
        if db.drop == "zero-days":
            days = range(0)  # the old wording: a code fix rebuilds "over no days"
        if db.drop != "rebuild-ready" and any(day not in db.files for day in days):
            return "not ready"
        counts = recompute(db, days, db.counts[first_bad - 1]) if days else {}
        yield "locked"
        if crash:
            return "crashed"
        db.counts |= counts
        db.hashes |= {day: db.files.get(day, 0) for day in days}
        db.by |= dict.fromkeys(days, code)
        db.code = code
        return "applied"
    finally:
        db.locks.held.discard("state")


@dataclass(frozen=True)
class Shadow:
    """Balances built in a separate table without the lock, and what they were built from."""

    first: int
    start: int
    counts: dict[int, int]
    hashes: dict[int, int]


def build_shadow(db: Balance, first: int) -> Shadow:
    days = range(first, db.last_day + 1)
    start = db.counts[first - 1]
    return Shadow(first, start, recompute(db, days, start), {day: db.files[day] for day in days})


def switch(db: Balance, shadow: Shadow, code: int, crash: bool = False) -> Txn:
    yield "start"
    yield from db.lock()
    try:
        if db.drop != "shadow-code" and db.code > code:
            return "aborted"
        days = range(shadow.first, db.last_day + 1)
        if any(day not in db.files for day in days):
            return "not ready"
        start = db.counts[shadow.first - 1]
        if db.drop != "shadow-start" and start != shadow.start:
            redo = shadow.first
        else:
            built = shadow.hashes.items()
            changed = [d for d, h in built if db.drop != "shadow-hash" and db.files[d] != h]
            redo = min(changed, default=shadow.first + len(shadow.counts))
        counts = {day: shadow.counts[day] for day in days if day < redo}
        hashes = {day: shadow.hashes[day] for day in days if day < redo}
        rest = range(redo, db.last_day + 1)
        counts |= recompute(db, rest, counts.get(redo - 1, start))
        hashes |= {day: db.files[day] for day in rest}
        yield "locked"
        if crash:
            return "crashed"
        db.counts |= counts
        db.hashes |= hashes
        db.by |= dict.fromkeys(days, code)
        db.code = code
        return "applied"
    finally:
        db.locks.held.discard("state")


def mismatches(db: Balance) -> dict[str, list[int]]:
    """Per applied day, stored balance against the sum of the movements. The page's printed query,
    which also reports missing and extra rows, is run on its own in the tests."""
    wrong: dict[str, list[int]] = {}
    expected = db.counts[0]
    for day in range(1, db.last_day + 1):
        expected += db.files.get(day, 0)
        if db.counts[day] != expected:
            wrong[str(day)] = [db.counts[day], expected]
    return wrong


MOVES = {1: -2, 2: 4, 3: -1}


def applied(days: int, files: dict[int, int], drop: str = "") -> Balance:
    db = Balance(files=dict(files), drop=drop)
    for day in range(1, days + 1):
        drain(run_day(db, day, 1))
    return db


def balance_cases(drop: str = "") -> dict[str, Any]:
    db = Balance(files={}, drop=drop)
    rows: list[dict[str, Any]] = []

    def note(name: str, result: str, day: int | None = None) -> None:
        count = db.counts[db.last_day if day is None else day]
        rows.append(
            {
                "case": name,
                "result": result,
                "count": count,
                "last_day": db.last_day,
                "code": db.code,
            }
        )

    note("d1_before_its_file", drain(run_day(db, 1, 1)))
    db.files[1] = MOVES[1]
    note("d1", drain(run_day(db, 1, 1)))
    note("d1_again", drain(run_day(db, 1, 1)))
    db.files[3] = MOVES[3]
    note("d3_before_d2", drain(run_day(db, 3, 1)))
    db.files[2] = MOVES[2]
    note("d2", drain(run_day(db, 2, 1)))
    note("d3", drain(run_day(db, 3, 1)))
    db.files[4] = 2
    one, two = interleave(run_day(db, 4, 1), run_day(db, 4, 1))
    note("d4_first_runner", one)
    note("d4_second_runner", two)
    db.files[1] = -1
    note("d1_changed_input", drain(run_day(db, 1, 1)))
    note("rebuild_from_d1", drain(rebuild(db, 1, 1)))
    rebuilt = {str(day): db.counts[day] for day in range(1, 5)}
    db.files[5] = 1
    note("d5_crash", drain(run_day(db, 5, 1, crash=True)))
    note("d5_rerun", drain(run_day(db, 5, 1)))
    db.files[6] = 3
    note("d6_code_2_before_rebuild", drain(run_day(db, 6, 2)))
    note("rebuild_code_2", drain(rebuild(db, 1, 2)))
    note("d6_code_1_after_rebuild", drain(run_day(db, 6, 1)))
    note("d6_code_2", drain(run_day(db, 6, 2)))
    return {"balance": rows, "rebuilt_counts": rebuilt, "two_runners_d4": [one, two]}


def race_d7(drop: str = "") -> dict[str, Any]:
    """Row 12: d6's movements change; a rebuild from d6 and a run for d7, in both commit orders."""
    out: dict[str, Any] = {}
    for order in ("rebuild_first", "day_first"):
        # The sheet's state after row 11: d1 already corrected to -1, d1 to d6 under code 2.
        db = applied(5, {1: -1, 2: 4, 3: -1, 4: 2, 5: 1, 6: 3, 7: -2}, drop)
        drain(rebuild(db, 1, 2))
        drain(run_day(db, 6, 2))
        db.files[6] = 5
        fix, day = rebuild(db, 6, 2), run_day(db, 7, 2)
        if order == "rebuild_first":
            fixed, ran = interleave(fix, day)
        else:
            until(fix, "start")  # the rebuild has begun but holds no lock yet
            ran = drain(day)
            fixed = drain(fix)
        out[order] = {
            "rebuild": fixed,
            "d7": ran,
            "count_d6": db.counts[6],
            "count_d7": db.counts.get(7),
        }
    return out


def repair_overlap(drop: str = "") -> dict[str, Any]:
    """What breaks row 1: two unguarded runs added d2 twice; then the guard and the rebuild."""
    count = 8
    count = count + MOVES[2] + MOVES[2]  # no guard: both runs add d2
    # The guard is added with a state row naming the last applied day. No hashes exist yet.
    db = Balance(files=dict(MOVES), counts={0: 10, 1: 8, 2: count}, last_day=2, drop=drop)
    out: dict[str, Any] = {"unguarded": count, "wrong_before": mismatches(db)}
    out["d2_rerun_before_rebuild"] = [drain(run_day(db, 2, 1)), db.counts[2]]
    out["rebuild_crash"] = drain(rebuild(db, 2, 1, crash=True))
    out["count_after_crash"] = db.counts[2]
    out["rebuild"] = drain(rebuild(db, 2, 1))
    out |= {"count": db.counts[2], "wrong_after": mismatches(db)}
    out["d2_after"] = drain(run_day(db, 2, 1))
    out["two_rebuilds"] = [*interleave(rebuild(db, 2, 1), rebuild(db, 2, 1)), db.counts[2]]
    out["d1_after"] = drain(run_day(db, 1, 1))
    return out


def repair_bad_input(drop: str = "") -> dict[str, Any]:
    """What breaks row 4, bad input: d5 has no usable file; every later day waits."""
    db = applied(4, MOVES | {4: 2, 6: 3}, drop)
    out: dict[str, Any] = {"d5_without_file": drain(run_day(db, 5, 1))}
    out["d6_while_d5_waits"] = drain(run_day(db, 6, 1))
    db.files[5] = 1  # the corrected file arrives
    out["d5_crash"] = drain(run_day(db, 5, 1, crash=True))
    out["d5_two_runners"] = list(interleave(run_day(db, 5, 1), run_day(db, 5, 1)))
    out["d6_after"] = drain(run_day(db, 6, 1))
    return out | {"count_d5": db.counts.get(5), "count_d6": db.counts.get(6)}


def repair_bad_code(drop: str = "") -> dict[str, Any]:
    """What breaks row 4, bad code: an old-code retry of d5 races the rebuild from d5."""
    files = MOVES | {4: 2, 5: 1}
    out: dict[str, Any] = {}
    for order in ("rebuild_first", "day_first"):
        db = applied(4, files, drop)
        fix, old = rebuild(db, 5, 2), run_day(db, 5, 1)
        if order == "rebuild_first":
            fixed, ran = interleave(fix, old)
        else:
            until(fix, "start")
            ran = drain(old)
            fixed = drain(fix)
        out[order] = {
            "rebuild": fixed,
            "old_d5": ran,
            "rerun_d5": drain(run_day(db, 5, 2)),
            "d5_computed_by": db.by.get(5),
            "code": db.code,
        }
    db = applied(4, files, drop)
    out["crash"] = {
        "first": drain(rebuild(db, 5, 2, crash=True)),
        "code_after_crash": db.code,
        "retry": drain(rebuild(db, 5, 2)),
        "code": db.code,
    }
    return out


def rebuild_missing_file(drop: str = "") -> dict[str, Any]:
    db = applied(4, MOVES | {4: 2}, drop)
    del db.files[3]
    result = drain(rebuild(db, 1, 2))
    counts = {str(day): db.counts[day] for day in range(1, 5)}
    return {"result": result, "counts": counts, "code": db.code}


def shadow_cases(drop: str = "") -> dict[str, Any]:
    """Practice 4: build from d3 without the lock, then switch, with something happening between."""
    files = MOVES | {4: 2, 5: 1, 6: 3}
    out: dict[str, Any] = {}

    def start() -> tuple[Balance, Shadow]:
        db = applied(4, files, drop)
        return db, build_shadow(db, 3)

    def note(name: str, db: Balance, result: str) -> None:
        out[name] = {
            "result": result,
            "code": db.code,
            "wrong": mismatches(db),
            "hashes_match_files": all(db.hashes[d] == db.files[d] for d in db.hashes),
            "rebuilt_by": sorted({db.by[d] for d in range(3, db.last_day + 1)}),
        }

    db, shadow = start()
    drain(run_day(db, 5, 1))  # old code keeps running until the switch
    note("days_applied_meanwhile", db, drain(switch(db, shadow, 2)))

    db, shadow = start()
    db.files[1] = -1
    drain(rebuild(db, 1, 1))  # d3 and d4 keep their input but start from another balance
    note("earlier_rebuild_moved_the_start", db, drain(switch(db, shadow, 2)))

    db, shadow = start()
    db.files[4] = 6
    note("a_built_day_changed", db, drain(switch(db, shadow, 2)))

    db, shadow = start()
    drain(rebuild(db, 1, 3))
    note("newer_code_already_stored", db, drain(switch(db, shadow, 2)))

    db, shadow = start()
    drain(switch(db, shadow, 2, crash=True))
    note("crash_then_retry", db, drain(switch(db, shadow, 2)))

    db, shadow = start()
    out["race"] = list(interleave(switch(db, shadow, 2), run_day(db, 5, 1)))
    return out


# Day load (claim 17): an open attempt row and staging per attempt, one publish transaction per ride
# day, and a cleanup sweep.


@dataclass(frozen=True)
class Version:
    code: int
    input: int
    rows: tuple[str, ...]  # what was published; equality stands for the content hash


@dataclass
class Days:
    drop: str = ""
    published: dict[str, Version] = field(default_factory=dict[str, Version])
    staging: dict[tuple[str, str], list[str]] = field(
        default_factory=dict[tuple[str, str], list[str]]
    )
    attempts: dict[tuple[str, str], str] = field(
        default_factory=dict[tuple[str, str], str]  # (day, attempt id): open or closed
    )
    locks: Locks = field(default_factory=Locks)


def rides(n: int, tag: str = "r") -> list[str]:
    return [f"{tag}{i}" for i in range(1, n + 1)]


def load(
    db: Days,
    day: str,
    attempt: str,
    version: tuple[int, int],
    rows: list[str] | None,
    crash: str = "",
    run_id: str = "run-1",
    resend: bool = False,
) -> Txn:
    """One attempt. `rows` None: the expected input has not arrived. Eight partitions, one per
    connection; a crash while staging stops after the fifth and cleans nothing up. `resend` sends
    the first partition a second time inside the same attempt."""
    if rows is None:
        if db.drop != "day-ready":
            return "not ready"
        rows = []
    key = (day, run_id if db.drop == "staging" else f"{run_id}/{attempt}")
    db.attempts[key] = "open"
    staged = db.staging.setdefault(key, [])
    parts = [rows[part::8] for part in range(8)]
    for number, part in enumerate(parts + parts[:1] if resend else parts):
        if crash == "staging" and number == 5:
            return "crashed"
        # Unique on (attempt id, ride id) with ON CONFLICT DO NOTHING; with no attempt ids
        # ("staging") there is nothing for that key to be unique on.
        blind = db.drop in ("staging", "staging-unique")
        staged.extend([ride for ride in part if blind or ride not in staged])
    yield "start"
    attempt_row = "/".join(key)
    yield from db.locks.take(attempt_row)
    locked = False
    try:
        if db.drop != "attempt-closed" and db.attempts[key] == "closed":
            return "closed"
        # SELECT FOR UPDATE on a day never published locks zero rows without the placeholder row.
        if db.drop != "day-lock" or day in db.published:
            yield from db.locks.take(day)
            locked = True
        code, number = version
        new = Version(code, number, tuple(sorted(db.staging.get(key, []))))
        now = db.published.get(day)
        verdict = ""
        if now:
            if db.drop != "day-version" and (code < now.code or number < now.input):
                verdict = "stale"
            elif (code, number) == (now.code, now.input):
                if new.rows == now.rows:
                    verdict = "duplicate"
                elif db.drop != "day-content":
                    verdict = "conflict"
        yield "locked"
        if crash == "commit":
            return "crashed"
        if not verdict:
            db.published[day], verdict = new, "applied"
        # Every answer closes the attempt and removes its staging rows, in this transaction.
        db.staging.pop(key, None)
        db.attempts[key] = "closed"
        return verdict
    finally:
        db.locks.held.discard(attempt_row)
        if locked:
            db.locks.held.discard(day)


def cleanup(db: Days, ended: set[str]) -> Txn:
    """The scheduled sweep: close each open attempt whose task has ended or overrun (`ended`),
    under that attempt's row lock, and delete the staging rows of every closed attempt."""
    yield "start"
    for key in list(db.attempts):
        if db.attempts[key] == "open" and key[1] not in ended:
            continue
        attempt_row = "/".join(key)
        yield from db.locks.take(attempt_row)
        db.attempts[key] = "closed"
        db.staging.pop(key, None)
        db.locks.held.discard(attempt_row)
    return "swept"


def cleanup_cases(drop: str = "") -> dict[str, Any]:
    day = "2026-11-04"

    def left(db: Days) -> int:
        return sum(len(rows) for rows in db.staging.values())

    def open_ids(db: Days) -> list[str]:
        return [key[1] for key, state in db.attempts.items() if state == "open"]

    def published(db: Days) -> int | None:
        return len(db.published[day].rows) if day in db.published else None

    db = Days(drop)
    drain(load(db, day, "1", (1, 1), rides(8), "staging"))
    crashed: dict[str, Any] = {"open_before": open_ids(db), "rows_before": left(db)}
    drain(cleanup(db, {"run-1/1"}))
    crashed |= {"open_after": open_ids(db), "rows_after": left(db)}
    db.staging[(day, "run-1/1")] = ["late"]  # a closed attempt writes one more row
    drain(cleanup(db, set()))
    crashed["rows_after_a_late_write_and_sweep"] = left(db)

    db = Days(drop)
    alive = load(db, day, "1", (1, 1), rides(8))
    until(alive, "start")  # staged, not yet publishing, and wrongly taken for dead
    drain(cleanup(db, {"run-1/1"}))
    cleanup_first = {
        "publish": drain(alive),
        "published_rows": published(db),
        "rows_left": left(db),
    }

    db = Days(drop)
    alive = load(db, day, "1", (1, 1), rides(8))
    until(alive, "locked")
    sweep = cleanup(db, {"run-1/1"})
    waited = until(sweep, "waiting") is None
    verdict = drain(alive)
    drain(sweep)
    publish_first = {
        "cleanup_waited": waited,
        "publish": verdict,
        "published_rows": published(db),
        "rows_left": left(db),
    }

    db = Days(drop)
    answers: list[list[Any]] = []
    steps = (((1, 2), 5), ((1, 2), 5), ((1, 1), 5), ((1, 2), 7), ((1, 3), 0))
    for number, (version, n) in enumerate(steps):
        result = drain(load(db, day, str(number), version, rides(n)))
        answers.append([result, len(open_ids(db)), left(db)])

    db = Days(drop)
    twice = drain(load(db, day, "1", (1, 1), rides(8), resend=True))
    return {
        "cleanup": {
            "crashed": crashed,
            "cleanup_first": cleanup_first,
            "publish_first": publish_first,
            "answers": answers,
            "part_sent_twice": {"publish": twice, "published_rows": published(db)},
        }
    }


def day_cases(drop: str = "") -> list[dict[str, Any]]:
    db, day = Days(drop), "2026-11-01"
    out: list[dict[str, Any]] = []
    steps: tuple[tuple[str, tuple[int, int], int | None, str], ...] = (
        ("no_file_yet_on_a_new_day", (1, 1), None, ""),
        ("code1_input1", (1, 1), 5, ""),
        ("same_again", (1, 1), 5, ""),
        ("input2", (1, 2), 6, ""),
        ("older_input", (1, 1), 5, ""),
        ("same_versions_other_content", (1, 2), 7, ""),
        ("higher_code_lower_input", (2, 1), 5, ""),
        ("code_fix_backfill", (2, 2), 6, ""),
        ("older_code_higher_input", (1, 3), 8, ""),
        ("both_higher", (2, 3), 8, ""),
        ("no_input_file", (2, 4), None, ""),
        ("crash_before_commit", (2, 4), 4, "commit"),
        ("retry_after_crash", (2, 4), 4, ""),
        ("quiet_day", (2, 5), 0, ""),
    )
    for number, (name, version, n, crash) in enumerate(steps):
        rows = None if n is None else rides(n)
        result = drain(load(db, day, f"try-{number}", version, rows, crash))
        now = db.published.get(day)
        out.append({"case": name, "result": result, "rows": None if now is None else len(now.rows)})
    return out


def first_writers(drop: str = "") -> dict[str, Any]:
    out: dict[str, Any] = {}
    for order in ("newer_first", "older_first"):
        db, day = Days(drop), "2026-11-02"
        newer = load(db, day, "a", (1, 2), rides(6), run_id="backfill")
        older = load(db, day, "b", (1, 1), rides(5), run_id="daily")
        pair = (newer, older) if order == "newer_first" else (older, newer)
        first, second = interleave(*pair)
        now = db.published[day]
        out[order] = {
            "first": first,
            "second": second,
            "versions": [now.code, now.input],
            "rows": len(now.rows),
        }
    return out


def retry_staging(drop: str = "") -> dict[str, Any]:
    """What breaks row 2: connections run out after 5 of 8 partitions; the run is retried."""
    db, day = Days(drop), "2026-11-03"
    first = drain(load(db, day, "1", (1, 1), rides(8), "staging"))
    staged = sum(len(rows) for rows in db.staging.values())
    published = db.published.get(day)
    retry = drain(load(db, day, "2", (1, 1), rides(8)))
    rows = db.published[day].rows
    return {
        "first_attempt": first,
        "staged_by_first": staged,
        "published_after_crash": published,
        "retry": retry,
        "rows": len(rows),
        "distinct_rows": len(set(rows)),
        "staging_left": len(db.staging),
        "rerun": drain(load(db, day, "3", (1, 1), rides(8))),
    }


# Estimates (claims 19 to 21, practice 1 and 2).


def backfill(days: int, minutes: int, runners: int, connections_each: int) -> dict[str, int]:
    return {
        "minutes": makespan([minutes] * days, runners),
        "connections": min(runners, days) * connections_each,
    }


def estimates() -> dict[str, Any]:
    fixed, per_hour = 20, 50
    jobs, pool, each = 100 - 60, 32, 8
    runners = pool // each
    practice = 24 // 6
    beside_daily = (24 - 6) // 6
    return {
        "backfill_90": {str(n): backfill(90, 12, n, 8) for n in (1, 4, 16)},
        "connection_budget": {"for_jobs": jobs, "pool": pool, "runners": runners},
        "hourly": {
            "minutes_by_hours": {str(h): fixed + per_hour * h for h in (1, 2, 3)},
            "behind_per_run": fixed + per_hour - 60,
            "keeps_up_from_hours": ceil(fixed / (60 - per_hour)),
            "keeps_up_at_60_per_hour": next(
                (h for h in range(1, 1000) if fixed + 60 * h <= 60 * h), None
            ),
        },
        "practice": {
            "1": {
                "runners": practice,
                "minutes": backfill(60, 5, practice, 6)["minutes"],
                "one_runner": backfill(60, 5, 1, 6)["minutes"],
            },
            "2": {
                "runners": beside_daily,
                "minutes": backfill(60, 5, beside_daily, 6)["minutes"],
                "connections": beside_daily * 6 + 6,
            },
        },
    }
