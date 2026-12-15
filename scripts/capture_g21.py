"""Replay a seeded workload through three exact TTLs and an hourly Bloom filter."""

import json
import random
import sys
from dataclasses import asdict, dataclass
from math import exp
from pathlib import Path

from sdde.event_dedup import BloomFilter, ExactWindow, bloom_shape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/patterns/g21/captured/capture.json"
MUTANT = ROOT / "results/g21/mutant-g21.json"
SEED = 21
RATE = 100
HOUR = 3600
DURATION = 3 * HOUR
WINDOWS = (300, HOUR, 2 * HOUR)
TARGET = 0.0001
ID_BYTES = 16
PACKED_BYTES = ID_BYTES + 8  # ID and expiry timestamp, excluding runtime overhead.
PROBE_COUNT = 200_000
PROD_RATE = 1_000_000
CHOSEN_MAX_PARALLELISM = 960  # 16 key groups for each of the 60 tasks.


@dataclass
class Results:
    caught: int = 0
    missed: int = 0
    false_drops: int = 0

    def observe(self, accepted: bool, repeat: bool) -> None:
        if repeat:
            self.missed += int(accepted)
            self.caught += int(not accepted)
        elif not accepted:
            self.false_drops += 1


@dataclass(frozen=True)
class Example:
    second: int
    event_id: int
    age: int
    exact_accepts: bool
    bloom_accepts: bool


def retry_age(rng: random.Random, now: int) -> int:
    band = rng.randrange(100)
    low, high = (1, 299) if band < 85 else (300, 3599) if band < 97 else (3600, 9000)
    return rng.randint(low if low <= now else 1, min(high, now))


def default_max_parallelism(parallelism: int) -> int:
    """Flink's value when none is set: 1.5x, up to a power of two, within 128 and 32768."""
    rounded = 1 << (parallelism + parallelism // 2 - 1).bit_length()
    return min(max(rounded, 128), 32768)


def key_group_split(max_parallelism: int, tasks: int, state_bytes: int) -> dict[str, int]:
    """Tasks hold whole key groups; IDs are assumed even across the groups."""
    fewest, tasks_with_one_more = divmod(max_parallelism, tasks)
    most = fewest + int(tasks_with_one_more > 0)
    return {
        "max_parallelism": max_parallelism,
        "fewest_groups": fewest,
        "most_groups": most,
        "tasks_with_most": tasks_with_one_more or tasks,
        "busiest_deliveries_per_second": round(PROD_RATE * most / max_parallelism),
        "busiest_rocks_bytes": state_bytes * most // max_parallelism,
    }


def sizing() -> dict[str, object]:
    partitions, tasks = 120, 60
    rocks_bytes, heap_bytes = 32, 100  # Budget assumptions, not backend measurements.
    restore_task_rate, restore_total_rate = 20_000_000, 600_000_000
    windows: list[dict[str, int | float]] = []
    for seconds in (HOUR, 24 * HOUR):
        keys = PROD_RATE * seconds
        rocks = keys * rocks_bytes
        windows.append(
            {
                "seconds": seconds,
                "keys": keys,
                "id_bytes": keys * ID_BYTES,
                "id_bytes_per_partition": keys * ID_BYTES // partitions,
                "id_bytes_per_task": keys * ID_BYTES // tasks,
                "rocks_bytes": rocks,
                "rocks_bytes_per_partition": rocks // partitions,
                "rocks_bytes_per_task": rocks // tasks,
                "heap_bytes": keys * heap_bytes,
                "restore_seconds": max(
                    rocks / restore_total_rate, rocks / tasks / restore_task_rate
                ),
            }
        )
    bits, hashes = bloom_shape(PROD_RATE * HOUR, TARGET)
    one_hour_rocks = PROD_RATE * HOUR * rocks_bytes
    new_ids = PROD_RATE * 98 // 100  # 2% of deliveries are repeats.
    return {
        "rate": PROD_RATE,
        "partitions": partitions,
        "tasks": tasks,
        "id_bytes": ID_BYTES,
        "rocks_bytes_per_key": rocks_bytes,
        "heap_bytes_per_key": heap_bytes,
        "restore_task_bytes_per_second": restore_task_rate,
        "restore_total_bytes_per_second": restore_total_rate,
        "catchup_capacity": 1_250_000,
        "windows": windows,
        "key_groups": [
            key_group_split(max_parallelism, tasks, one_hour_rocks)
            for max_parallelism in (default_max_parallelism(tasks), CHOSEN_MAX_PARALLELISM)
        ],
        "ledger": {
            "new_ids_per_second": new_ids,
            "rows_per_day": new_ids * 24 * HOUR,
            "id_bytes_per_day": new_ids * 24 * HOUR * ID_BYTES,
            "index_entries_per_hour": new_ids * HOUR,
        },
        "bloom_bits": bits,
        "bloom_hashes": hashes,
        "bloom_bytes": (bits + 7) // 8,
    }


def capture(*, rotate_bloom: bool = True) -> dict[str, object]:
    rng = random.Random(SEED)
    windows = [ExactWindow(seconds) for seconds in WINDOWS]
    exact_results = [Results() for _ in windows]
    bloom = BloomFilter(RATE * HOUR, TARGET)
    bloom_results = Results()
    lost_ids: set[int] = set()
    examples: dict[str, Example] = {}
    probe_hits = probe_inserted = inserted = 0
    ledger = bytearray(DURATION * RATE)
    lake_repeats = originals = duplicates = 0
    for now in range(DURATION):
        if now == HOUR:
            probe_inserted = inserted
            probe_hits = sum(bloom.might_contain((1 << 128) - 1 - p) for p in range(PROBE_COUNT))
        if rotate_bloom and now and now % HOUR == 0:
            bloom = BloomFilter(RATE * HOUR, TARGET)
            inserted = 0
        retries = 0 if now == 0 else 4 if now == 1 else 2
        # A first-delivery ID encodes its second and slot. The retry keeps that ID.
        for slot in range(RATE):
            age = retry_age(rng, now) if slot < retries else 0
            repeat = age > 0
            event_id = (now - age) * RATE + (rng.randrange(4, RATE) if repeat else slot)
            duplicates += int(repeat)
            originals += int(not repeat)
            lake_repeats += ledger[event_id]
            ledger[event_id] = 1
            decisions = [window.accept(now, event_id) for window in windows]
            for accepted, counts in zip(decisions, exact_results, strict=True):
                counts.observe(accepted, repeat)
            _, exact_accepts, _ = decisions
            bloom_accepts = bloom.accept(event_id)
            inserted += int(bloom_accepts)
            bloom_results.observe(bloom_accepts, repeat)
            if bloom_accepts:
                lost_ids.discard(event_id)
            elif not repeat:
                lost_ids.add(event_id)

            if not repeat and not bloom_accepts and "false_positive" not in examples:
                examples["false_positive"] = Example(now, event_id, age, exact_accepts, False)
            if repeat and "retry" not in examples and not exact_accepts and not bloom_accepts:
                examples["retry"] = Example(now, event_id, age, False, False)
            crosses_hour = now // HOUR != (now - age) // HOUR
            if crosses_hour and not exact_accepts and bloom_accepts and "boundary" not in examples:
                examples["boundary"] = Example(now, event_id, age, False, True)
            if repeat and exact_accepts and bloom_accepts and "expired" not in examples:
                examples["expired"] = Example(now, event_id, age, True, True)

    return {
        "seed": SEED,
        "rate": RATE,
        "seconds": DURATION,
        "events": originals + duplicates,
        "originals": originals,
        "duplicates": duplicates,
        "packed_bytes_per_key": PACKED_BYTES,
        "exact": [
            {
                "seconds": w.seconds,
                **asdict(r),
                "peak_keys": w.peak_keys,
                "packed_bytes": w.peak_keys * PACKED_BYTES,
            }
            for w, r in zip(windows, exact_results, strict=True)
        ],
        "bloom": {
            **asdict(bloom_results),
            "seconds": HOUR,
            "target": TARGET,
            "capacity": RATE * HOUR,
            "bits": bloom.bits,
            "hashes": bloom.hashes,
            "payload_bytes": len(bloom.payload),
            "probe_count": PROBE_COUNT,
            "probe_hits": probe_hits,
            "probe_inserted": probe_inserted,
            # (1 - e^(-kn/m))^k for the n IDs the filter holds when it is probed.
            "probe_expected_rate": round(
                (1 - exp(-bloom.hashes * probe_inserted / bloom.bits)) ** bloom.hashes, 9
            ),
            "unrecovered_ids": len(lost_ids),
        },
        "lake": {"unique_ids": sum(ledger), "duplicate_rows_removed": lake_repeats},
        "examples": {name: asdict(example) for name, example in examples.items()},
        "sizing": sizing(),
    }


def main(mutate: bool = False) -> int:
    result = capture(rotate_bloom=not mutate)
    path = MUTANT if mutate else OUT
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
