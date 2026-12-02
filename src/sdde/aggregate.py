"""P14: where the rows of one group meet. Pure functions over rides in partitions; no engine."""

from collections import Counter
from collections.abc import Callable
from typing import Any

Ride = dict[str, Any]  # station; a station A ride also has fare_cents and rider
Partitions = dict[str, list[Ride]]
Merge = Callable[[list[tuple[int, int]]], float]  # one (sum, count) per partition


def raw_shuffle(partitions: Partitions) -> dict[str, Any]:
    """Every row goes to the task of its station, which counts it."""
    crossing = [r["station"] for rows in partitions.values() for r in rows]
    return {"rows_crossing": len(crossing), "counts": dict(sorted(Counter(crossing).items()))}


def local_then_final(partitions: Partitions) -> dict[str, Any]:
    """Each partition counts its own rows; only those sub-totals cross and are added."""
    crossing = [
        (name, station, n)
        for name, rows in partitions.items()
        for station, n in sorted(Counter(r["station"] for r in rows).items())
    ]
    counts: Counter[str] = Counter()
    for _, station, n in crossing:
        counts[station] += n
    return {
        "rows_crossing": len(crossing),
        "crossing": crossing,
        "counts": dict(sorted(counts.items())),
    }


def by_station(partitions: Partitions) -> Partitions:
    """The same rides, stored with one partition per station."""
    out: Partitions = {}
    for rows in partitions.values():
        for ride in rows:
            out.setdefault(ride["station"], []).append(ride)
    return out


def already_partitioned(partitions: Partitions) -> dict[str, Any]:
    """No combine across partitions; refuses input where a station sits in two of them."""
    counts: dict[str, int] = {}
    for rows in partitions.values():
        for station, n in Counter(r["station"] for r in rows).items():
            if station in counts:
                raise ValueError(f"station {station} sits in two partitions")
            counts[station] = n
    return {"rows_crossing": 0, "counts": dict(sorted(counts.items()))}


def sum_and_count(parts: list[tuple[int, int]]) -> float:
    return sum(s for s, _ in parts) / sum(n for _, n in parts)


def average_of_averages(parts: list[tuple[int, int]]) -> float:
    return sum(s / n for s, n in parts) / len(parts)


def average(partitions: Partitions, merge: Merge = sum_and_count) -> dict[str, Any]:
    """Station A's average fare, merged from one (sum, count) per partition."""
    fares = [[r["fare_cents"] for r in rows if r["station"] == "A"] for rows in partitions.values()]
    parts = [(sum(f), len(f)) for f in fares]
    return {
        "sum_cents": sum(s for s, _ in parts),
        "count": sum(n for _, n in parts),
        "partition_averages": [round(s / n, 1) for s, n in parts],
        "merged": round(merge(parts), 1),
        "average_of_averages": round(average_of_averages(parts), 1),
    }


def distinct(partitions: Partitions) -> dict[str, Any]:
    riders = [{r["rider"] for r in rows if r["station"] == "A"} for rows in partitions.values()]
    per_partition = [len(found) for found in riders]
    return {
        "per_partition": per_partition,
        "summed": sum(per_partition),
        "true": len(set[str]().union(*riders)),
    }


def split(partitions: Partitions) -> dict[str, Any]:
    """Station A cut into two sub-keys, aggregated, then added: by rider and by row position."""
    rides = [r for rows in partitions.values() for r in rows if r["station"] == "A"]

    def twice(halves: list[list[Ride]]) -> dict[str, Any]:
        counts = [len(h) for h in halves]
        riders = [len({r["rider"] for r in h}) for h in halves]
        return {"counts": counts, "distinct": riders, "count": sum(counts), "riders": sum(riders)}

    return {
        "by_rider": twice(
            [[r for r in rides if int(r["rider"][1:]) % 2 == half] for half in (0, 1)]
        ),
        "by_position": twice([rides[0::2], rides[1::2]]),
    }


def estimate() -> dict[str, float]:
    """Assumed: 1e9 rides, 100 bytes a shuffled row, 5,000 stations, 1,000 map tasks."""
    rows, size, stations, tasks, riders = 1_000_000_000, 100, 5_000, 1_000, 10_000_000
    return {
        "raw_bytes": rows * size,
        "local_rows_bound": min(rows, tasks * stations),
        "local_bytes_bound": min(rows, tasks * stations) * size,
        "rider_rows_bound": min(rows, tasks * riders),
        "bytes_per_partition_of_200": rows * size // 200,
        "partitions_at_64_mb": rows * size / 64_000_000,
    }
