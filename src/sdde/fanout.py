"""P19 fan-out, a simulation of content/claims/p19.md. No orchestrator or engine runs."""

import heapq
from math import ceil
from typing import Any

from sdde.fence import Record, Table

MANIFEST = ("z1", "z2", "z3")
BAD = "quarantined"
GUARDS = ("manifest", "slots", "compare", "fence")


def makespan(minutes: list[int], slots: int) -> int:
    """A freed slot takes the next item in list order; no start-up time."""
    free = [0] * slots
    for item in minutes:
        heapq.heappush(free, heapq.heappop(free) + item)
    return max(free)


def slot(day: str, zone: str) -> str:
    return f"staging/{day}/{zone}"


def item(
    table: Table,
    day: str,
    zone: str,
    version: int,
    rides: int | None,
    attempt: int | None = None,
    crash: bool = False,
) -> str:
    """One mapped item. `rides` None means the file failed its check and is quarantined."""
    if zone not in MANIFEST:
        return "refused"
    record = Record({"file": version}, {"file": BAD if rides is None else rides})
    return table.put(slot(day, zone), record, attempt=attempt, crash=crash)


def read_slots(table: Table, day: str) -> tuple[Record, dict[str, int]]:
    """The record the join would publish, and the slot revisions it was built from."""
    keys = {zone: slot(day, zone) for zone in MANIFEST}
    rows = {zone: table.rows[key] for zone, key in keys.items() if key in table.rows}
    record = Record(
        {zone: row.versions["file"] for zone, row in rows.items()},
        {zone: row.content["file"] for zone, row in rows.items()},
    )
    seen = {key: table.revision.get(key, 0) for key in keys.values()}
    return record, {} if table.drop == "slots" else seen


def ready(table: Table, record: Record) -> bool:
    return table.drop == "manifest" or set(record.versions) == set(MANIFEST)


def join(table: Table, day: str, attempt: int | None = None) -> str:
    key = f"facts/{day}"
    number = table.claim(key) if attempt is None else attempt
    if not ready(table, read_slots(table, day)[0]):
        return "waiting"
    return table.write(key, number, lambda: read_slots(table, day))


def published(table: Table, day: str) -> dict[str, Any]:
    row = table.rows.get(f"facts/{day}")
    if row is None:
        return {"rides": None, "loaded": None, "quarantined": None}
    loaded = [v for v in row.content.values() if v != BAD]
    return {
        "rides": sum(loaded),
        "loaded": len(loaded),
        "quarantined": len(row.content) - len(loaded),
    }


def first_night(drop: str, day: str = "2026-11-26") -> tuple[Table, int]:
    table = Table(drop)
    for zone, rides in (("z1", 5), ("z2", 3), ("z3", None)):
        item(table, day, zone, 1, rides)
    attempt = table.claim(f"facts/{day}")
    join(table, day, attempt)
    return table, attempt


def cases(drop: str = "") -> list[dict[str, Any]]:
    day = "2026-11-26"
    table, first_join = first_night(drop)
    out: list[dict[str, Any]] = []

    def note(name: str, result: str) -> None:
        out.append({"case": name, "result": result} | published(table, day))

    def then_join(result: str) -> str:
        """The item's own verdict, or the join's when the item changed its slot."""
        return join(table, day) if result == "applied" else result

    note("first_run", "applied")
    note("z1_again", then_join(item(table, day, "z1", 1, 5)))
    note("z2_v2", then_join(item(table, day, "z2", 2, 4)))
    note("z2_v1_after", then_join(item(table, day, "z2", 1, 3)))
    note("z2_v2_other_content", then_join(item(table, day, "z2", 2, 6)))
    note("z9_not_in_manifest", item(table, day, "z9", 1, 7))
    one, two = table.claim(slot(day, "z1")), table.claim(slot(day, "z1"))
    item(table, day, "z1", 1, 5, attempt=two)
    note("z1_older_attempt", item(table, day, "z1", 1, 5, attempt=one))
    note("join_retry", join(table, day))
    note("z3_same_version_now_readable", then_join(item(table, day, "z3", 1, 2)))
    note("z3_replayed_v2", then_join(item(table, day, "z3", 2, 2)))
    note("join_older_attempt", join(table, day, first_join))
    return out


def crash(drop: str = "") -> dict[str, Any]:
    """A new day where z1's worker dies before its commit."""
    table, day = Table(drop), "2026-11-27"
    item(table, day, "z2", 1, 3)
    item(table, day, "z3", 1, None)
    result = item(table, day, "z1", 1, 5, crash=True)
    row = table.rows.get(slot(day, "z1"))
    return {
        "item": result,
        "z1_slot": None if row is None else row.content["file"],
        "join": join(table, day),
        "rides": published(table, day)["rides"],
    }


def race_slot(drop: str = "") -> dict[str, Any]:
    """The join reads the slots, z2 version 2 lands, then the join commits."""
    day = "2026-11-26"
    table = Table(drop)
    for zone, rides in (("z1", 5), ("z2", 3), ("z3", None)):
        item(table, day, zone, 1, rides)
    key = f"facts/{day}"
    attempt = table.claim(key)
    record, seen = read_slots(table, day)
    prepared = table.prepare(key, attempt, record, seen)
    item(table, day, "z2", 2, 4)
    commit = table.commit(prepared)
    reread = join(table, day, attempt) if commit == "lost" else commit
    return {
        "join_read": prepared.verdict,
        "join_commit": commit,
        "join_reread": reread,
        "rides": published(table, day)["rides"],
    }


def race_joins(drop: str = "") -> dict[str, Any]:
    """Join A reads, z2 version 2 lands, join B publishes it, then A commits."""
    day = "2026-11-26"
    table = Table(drop)
    for zone, rides in (("z1", 5), ("z2", 3), ("z3", None)):
        item(table, day, zone, 1, rides)
    key = f"facts/{day}"
    a = table.claim(key)
    record, seen = read_slots(table, day)
    prepared = table.prepare(key, a, record, seen)
    item(table, day, "z2", 2, 4)
    b_result = join(table, day)
    commit = table.commit(prepared)
    reread = join(table, day, a) if commit == "lost" else commit
    return {
        "a_read": prepared.verdict,
        "b": b_result,
        "a_commit": commit,
        "a_reread": reread,
        "rides": published(table, day)["rides"],
    }


def timings() -> dict[str, Any]:
    items, per_task = 2000, 10
    big = [40] + [4] * 89
    return {
        "minutes_by_concurrency": {str(n): makespan([3] * 200, n) for n in (1, 16, 128)},
        "batched": {
            "items": items,
            "over_default_map_length": items > 1024,
            "tasks": ceil(items / per_task),
            "minutes_per_task": 3 * per_task,
            "batched_minutes_at_16": makespan([3 * per_task] * ceil(items / per_task), 16),
            "unbatched_minutes_at_16": makespan([3] * items, 16),
        },
        "practice": {
            "lower_bound": max(max(big), ceil(sum(big) / 10)),
            "big_first": makespan(big, 10),
            "big_last": makespan(big[::-1], 10),
        },
        "spare_connections_at_16": 20 - 16,
    }
