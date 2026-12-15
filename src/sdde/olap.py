"""A8 real-time OLAP: the seeded week of ride starts, and the sparse-index rule the page prints.

`rides()` builds the same rows every time from its seed. `granules()` is the rule a MergeTree part's
primary index follows: the index keeps the sorting key of the first row of each granule (a mark),
so a granule can be skipped only when the key range between its mark and the next one cannot hold
a matching row. `scripts/capture_a8.py` checks this rule against the marks and the granule counts
that ClickHouse itself reports.
"""

import random
from dataclasses import dataclass
from datetime import UTC, datetime

SEED = 20261215
STATIONS = 600
RIDERS = 60_000
DAYS = 7
RIDES = 350_000
BATCH = 43_750  # eight inserts of the week, in arrival order
WEEK_START = int(datetime(2026, 12, 7, tzinfo=UTC).timestamp())  # Monday 00:00 UTC
# Relative ride starts per hour of the day, 00:00 to 23:00.
HOURLY = (1, 0.5, 0.3, 0.3, 0.5, 1.5, 4, 8, 10, 6, 4, 4, 5, 5, 4, 5, 7, 10, 9, 6, 4, 3, 2, 1.5)
LATE_SHARE = 0.01  # one ride in a hundred arrives 1 to 30 minutes late


@dataclass(frozen=True, slots=True)
class Ride:
    ride_id: int
    station_id: int
    event_time: int  # unix seconds, UTC
    rider_id: int
    bike_type: str
    arrival: float  # unix seconds; decides the insert batch, not stored


def rides(seed: int = SEED, count: int = RIDES) -> list[Ride]:
    """A week of ride starts at 600 stations, in arrival order.

    Station and rider popularity follow 1/rank^0.8 and 1/rank^0.7. Ride ids follow event time.
    """
    rng = random.Random(seed)
    station_weight = [1 / rank**0.8 for rank in range(1, STATIONS + 1)]
    rng.shuffle(station_weight)
    rider_weight = [1 / rank**0.7 for rank in range(1, RIDERS + 1)]
    days = [rng.randrange(DAYS) for _ in range(count)]
    hours = rng.choices(range(24), HOURLY, k=count)
    seconds = [rng.randrange(3600) for _ in range(count)]
    stations = rng.choices(range(1, STATIONS + 1), station_weight, k=count)
    riders = rng.choices(range(1, RIDERS + 1), rider_weight, k=count)
    electric = [rng.random() < 0.4 for _ in range(count)]
    late = [rng.random() < LATE_SHARE for _ in range(count)]
    delays = [rng.uniform(60, 1800) if lt else rng.expovariate(1 / 4) for lt in late]
    starts = [
        WEEK_START + d * 86_400 + h * 3600 + s for d, h, s in zip(days, hours, seconds, strict=True)
    ]
    order = sorted(range(count), key=lambda i: (starts[i], i))
    out = [
        Ride(
            ride_id=n + 1,
            station_id=stations[i],
            event_time=starts[i],
            rider_id=riders[i],
            bike_type="electric" if electric[i] else "classic",
            arrival=starts[i] + delays[i],
        )
        for n, i in enumerate(order)
    ]
    out.sort(key=lambda r: (r.arrival, r.ride_id))
    return out


def batches(rows: list[Ride], size: int = BATCH) -> list[list[Ride]]:
    return [rows[i : i + size] for i in range(0, len(rows), size)]


Key = tuple[int, int]  # (station_id, event_time)
NEVER = 2**32  # later than any DateTime


# code: start
@dataclass(frozen=True, slots=True)
class Box:
    """A filter on the sorting key: station_id in [s0, s1] and event_time in [t0, t1]."""

    s0: int
    s1: int
    t0: int
    t1: int


def may_hold(low: Key, high: Key, box: Box) -> bool:
    """Can a row with key between low and high (sorted order) match the box?"""
    if low[0] == high[0]:  # one station: its times run from low to high
        return box.s0 <= low[0] <= box.s1 and low[1] <= box.t1 and high[1] >= box.t0
    if high[0] - low[0] > 1 and box.s0 < high[0] and box.s1 > low[0]:
        return True  # a whole station in between, every time of day
    first = box.s0 <= low[0] <= box.s1 and box.t1 >= low[1]  # rest of low's station
    last = box.s0 <= high[0] <= box.s1 and box.t0 <= high[1]  # start of high's station
    return first or last


def keeps_time(marks: list[Key], ratio: float = 0.9) -> bool:
    """Does the in-memory index keep event_time? Not when station_id changes at `ratio` of the
    marks or more (primary_key_ratio_of_unique_prefix_values_to_skip_suffix_columns)."""
    changes = sum(marks[i][0] != marks[i - 1][0] for i in range(1, len(marks)))
    return changes / len(marks) < ratio


def granules(marks: list[Key], box: Box, ratio: float = 0.9) -> list[int]:
    """Granules the primary index cannot skip. marks[i] is the first key of granule i;
    the last mark is the key of the part's last row."""
    if not keeps_time(marks, ratio):  # event_time unknown: only station_id can skip
        box = Box(box.s0, box.s1, 0, NEVER)
    return [i for i in range(len(marks) - 1) if may_hold(marks[i], marks[i + 1], box)]


def part_may_hold(min_time: int, max_time: int, box: Box) -> bool:
    """The per-part min-max index on the partition key's column, event_time."""
    return min_time <= box.t1 and max_time >= box.t0


# code: end


def utc(text: str) -> int:
    return int(datetime.fromisoformat(text).replace(tzinfo=UTC).timestamp())
