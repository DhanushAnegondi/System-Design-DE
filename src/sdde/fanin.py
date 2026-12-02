"""P18 fan-in, a simulation of content/claims/p18.md. No orchestrator or engine runs.

Times are when a join becomes eligible under the rule; a real task start can be later.
"""

from math import ceil
from typing import Any

from sdde.fence import Record, Table

RIDES = {"north": 40, "south": 30, "east": 20, "west": 10}
ARRIVALS = {"east": "06:10", "north": "06:20", "south": "06:40", "west": "07:40"}
DEADLINE = "07:00"
KEY = "city/2026-11-26"


def city(*zones: str, version: dict[str, int] | None = None, **rides: int) -> Record:
    """The city record for these zones; version 1 and the fixed ride counts unless given."""
    versions = {z: (version or {}).get(z, 1) for z in zones}
    return Record(versions, {z: rides.get(z, RIDES[z]) for z in zones})


def arrived(by: str) -> list[str]:
    return [z for z, at in ARRIVALS.items() if at <= by]


def summary(record: Record) -> dict[str, Any]:
    return {
        "rides": sum(record.content.values()),
        "zones": len(record.versions),
        "complete": record.versions.keys() == RIDES.keys(),
    }


def waiting_rules() -> dict[str, list[dict[str, Any]]]:
    def at(time: str, zones: list[str]) -> dict[str, Any]:
        return {"at": time} | summary(city(*zones))

    first, last = min(ARRIVALS.values()), max(ARRIVALS.values())
    return {
        "wait_for_all": [at(last, arrived(last))],
        "partial_at_deadline": [at(DEADLINE, arrived(DEADLINE)), at(last, arrived(last))],
        "first_one": [at(first, arrived(first))],
    }


def at_deadline(drop: str) -> tuple[Table, int]:
    table = Table(drop)
    attempt = table.claim(KEY)
    table.put(KEY, city(*arrived(DEADLINE)), attempt=attempt)
    return table, attempt


def cases(drop: str = "") -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    partial, everyone = city(*arrived(DEADLINE)), city(*RIDES)

    def note(table: Table, name: str, result: str) -> None:
        row = summary(table.rows[KEY])
        out.append({"case": name, "result": result, "rides": row["rides"], "zones": row["zones"]})

    table, at_0700 = at_deadline(drop)
    at_0740 = table.claim(KEY)
    table.put(KEY, everyone, attempt=at_0740)
    note(table, "retry_of_0740", table.put(KEY, everyone))
    note(table, "replayed_0700_attempt", table.put(KEY, partial, attempt=at_0700))
    # The next cases use a new attempt number, so only the guard named by the case can refuse.
    note(table, "strict_subset_new_attempt", table.put(KEY, partial))
    note(table, "lower_attempt_same_set", table.put(KEY, everyone, attempt=at_0740))
    v2 = {"west": 2}
    note(table, "west_v2", table.put(KEY, city(*RIDES, version=v2, west=12)))
    note(table, "west_v1_after_v2", table.put(KEY, everyone))
    note(table, "west_v2_other_content", table.put(KEY, city(*RIDES, version=v2, west=11)))

    table, _ = at_deadline(drop)
    note(table, "crash_before_commit_0740", table.put(KEY, everyone, crash=True))
    other = city("north", "south", "west")
    note(table, "incomparable_same_size", table.put(KEY, other))
    note(table, "incomparable_smaller", table.put(KEY, city("north", "west")))
    return out


def zone_slot(drop: str = "") -> dict[str, Any]:
    """West's own slot: a late attempt 1, then the same version resent with other rows."""
    table, key = Table(drop), "staging/2026-11-26/west"
    one, two = table.claim(key), table.claim(key)
    record = city("west")
    return {
        "attempt_2": table.put(key, record, attempt=two),
        "attempt_1_after": table.put(key, record, attempt=one),
        "same_version_other_rows": table.put(key, city("west", west=11)),
        "rides": table.rows[key].content["west"],
    }


def race(drop: str = "") -> dict[str, Any]:
    """The 07:00 writer reads, the 07:40 writer commits, then the 07:00 writer commits."""
    table = Table(drop)
    partial = city(*arrived(DEADLINE))
    a = table.claim(KEY)
    a_read = table.prepare(KEY, a, partial)
    b_result = table.put(KEY, city(*RIDES))
    a_commit = table.commit(a_read)
    a_reread = table.put(KEY, partial, attempt=a) if a_commit == "lost" else a_commit
    row = summary(table.rows[KEY])
    return {
        "a_read": a_read.verdict,
        "b": b_result,
        "a_commit": a_commit,
        "a_reread": a_reread,
        "rides": row["rides"],
        "zones": row["zones"],
    }


def practice(drop: str = "") -> dict[str, Any]:
    """Five inputs, due 02:00; central fails at 01:30 and is redelivered at 03:00."""
    ok = {"east": "01:05", "north": "01:10", "south": "01:20", "west": "02:40"}
    failed = {"central": "01:30"}
    expected = ok.keys() | failed.keys()
    table = Table(drop)

    def record(zones: list[str]) -> Record:
        return Record(dict.fromkeys(zones, 1), dict.fromkeys(zones, "delivered"))

    publishes: list[dict[str, Any]] = []
    first_attempt, retry = 0, ""
    for time in ("02:00", "02:40", "03:00"):
        done = ok | ({"central": "03:00"} if time == "03:00" else {})
        zones: list[str] = sorted(z for z, at in done.items() if at <= time)
        attempt = table.claim(KEY)
        first_attempt = first_attempt or attempt
        result = table.put(KEY, record(zones), attempt=attempt)
        publishes.append(
            {"at": time, "result": result, "zones": zones, "complete": set(zones) == expected}
        )
        if time == "02:40":
            retry = table.put(KEY, record(publishes[0]["zones"]), attempt=first_attempt)
    return {
        "eligible_after": {
            "all_success": None if failed else max(ok.values()),
            "one_success": min(ok.values()),
            "one_failed": min(failed.values()),
            "all_done": max([*ok.values(), *failed.values()]),
        },
        "publishes": publishes,
        "retry_of_0200_at_0250": retry,
    }


def estimate() -> dict[str, Any]:
    """Each input on time 99 days in 100, independently; at most 100 parents per join task."""
    days: list[dict[str, Any]] = []
    for n in (4, 20, 100):
        p = 0.99**n
        days.append(
            {
                "inputs": n,
                "all_on_time_percent": round(100 * p, 1),
                "late_days": round(365 * (1 - p)),
            }
        )
    return {"days": days, "joins_for_250_inputs": {"first_level": ceil(250 / 100), "final": 1}}
