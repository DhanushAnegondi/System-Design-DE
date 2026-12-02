"""M6 computed example: bronze rows in, silver, the other four places and gold totals out.

Computed by this code, not run on a lake engine.
"""

from collections.abc import Callable
from decimal import Decimal, InvalidOperation
from typing import Any

STATIONS = ("ST-01", "ST-02")  # the known stations
UNKNOWN = "unknown"
# message, ride, version, start station, fare as the feed sent it. The claim sheet's practice rows.
MESSAGES = [
    ("m1", "r1", 1, "ST-01", "2.50"),
    ("m2", "r1", 1, "ST-01", "2.50"),
    ("m3", "r2", 1, "ST-02", "3,00"),
    ("m4", "r3", 1, "ST-99", "4.00"),
    ("m5", "r4", 1, "ST-02", "1.50"),
    ("m6", "r1", 2, "ST-01", "2.00"),
    ("m7", "r2", 2, "ST-02", "3.00"),
    ("m8", "r1", 1, "ST-01", "2.50"),  # an exact copy of m1
    ("m9", "r4", 1, "ST-02", "9.50"),
]
SETS = {"six": 6, "eight": 8, "nine": 9}
Row = dict[str, Any]


def messages(count: int) -> list[Row]:
    names = ("message", "ride", "version", "station", "fare")
    return [dict(zip(names, row, strict=True)) for row in MESSAGES[:count]]


def read_fare(text: str) -> Decimal | None:
    try:
        fare = Decimal(text)
    except InvalidOperation:
        return None
    return fare if fare.is_finite() else None


def money(value: Decimal) -> str:
    return f"{value:.2f}"


def totals(rows: list[Row]) -> dict[str, Any]:
    by_station = {
        station: money(
            sum((Decimal(r["fare"]) for r in rows if r["station_key"] == station), Decimal())
        )
        for station in (*STATIONS, UNKNOWN)
    }
    return {"totals": by_station, "total": money(sum(map(Decimal, by_station.values()), Decimal()))}


def typed(bronze: list[Row]) -> tuple[list[Row], list[Row]]:
    """Rule 1: a fare that does not read as a number goes to quarantine, with the reason."""
    good: list[Row] = []
    quarantine: list[Row] = []
    for row in bronze:
        fare = read_fare(row["fare"])
        if fare is None:
            reason = f"fare is not a number: {row['fare']}"
            quarantine.append({"message": row["message"], "ride": row["ride"], "reason": reason})
        else:
            key = row["station"] if row["station"] in STATIONS else UNKNOWN  # rule 4
            good.append(row | {"fare": money(fare), "station_key": key})
    return good, quarantine


def rebuild(bronze: list[Row]) -> Row:
    """Every bronze row ends in exactly one of silver, quarantine, repeats, replaced and held."""
    good, quarantine = typed(bronze)
    distinct: dict[tuple[str, int, str, str], Row] = {}
    repeats: list[str] = []
    for row in good:  # rule 2
        content = (row["ride"], row["version"], row["station"], row["fare"])
        if content in distinct:
            repeats.append(row["message"])
        else:
            distinct[content] = row
    silver: list[Row] = []
    replaced: list[str] = []
    held: list[str] = []
    for ride in sorted({r["ride"] for r in distinct.values()}):  # rule 3
        rows = [r for r in distinct.values() if r["ride"] == ride]
        top = max(r["version"] for r in rows)
        replaced += [r["message"] for r in rows if r["version"] < top]
        newest = [r for r in rows if r["version"] == top]
        if len(newest) == 1:
            silver.append(newest[0])
        else:
            held += [r["message"] for r in newest]
    out: Row = {
        "silver": silver,
        "quarantine": sorted(quarantine, key=lambda r: r["message"]),
        "repeats": sorted(repeats),
        "replaced": sorted(replaced),
        "held": sorted(held),
    }
    out["counts"] = {name: len(out[name]) for name in out}
    return out | totals(silver)  # rule 5


def last_arrival(bronze: list[Row]) -> Row:
    """The colleague's rule of practice task 3: the last readable message to arrive, per ride."""
    good, _ = typed(bronze)
    silver = sorted({r["ride"]: r for r in good}.values(), key=lambda r: r["ride"])
    return {"silver": silver} | totals(silver)


def estimate() -> dict[str, int]:
    """Assumed: 1,000,000 rides a day, 1.2 messages a ride, 500 B raw and 200 B silver."""
    rides = 1_000_000
    return {"bronze_bytes_a_day": rides * 12 // 10 * 500, "silver_bytes_a_day": rides * 200}


def computed(pick: Callable[[list[Row]], Row] = rebuild) -> Row:
    """The whole example. `pick` is the silver rule; the mutation check swaps it."""
    bronze = {name: messages(count) for name, count in SETS.items()}
    runs = {name: rebuild(rows) | pick(rows) for name, rows in bronze.items()}
    readable = typed(bronze["six"])[0]
    return {
        "label": "worked example, computed, not a run",
        "known_stations": list(STATIONS),
        "bronze": bronze,
        "runs": runs,
        # The rebuild after each of the six arrivals, one per walkthrough step on the page.
        "steps": [pick(messages(count)) for count in range(1, SETS["six"] + 1)],
        "bronze_sum_of_readable_fares": money(
            sum((Decimal(r["fare"]) for r in readable), Decimal())
        ),
        "last_arrival_eight": last_arrival(bronze["eight"]),
        "estimate": estimate(),
    }
