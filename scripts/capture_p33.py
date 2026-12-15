"""Measure frequency and latency estimates on seeded Zipf traffic.

Run via capture_patterns.py p33 or directly. --mutate writes a counterexample
with deliberately broken partition reductions to results/p33.
"""

from __future__ import annotations

import json
import random
import re
from bisect import bisect_left, bisect_right
from collections import Counter
from math import ceil, floor
from pathlib import Path

import duckdb

from sdde.stream_summaries import CountMin, MisraGries, SketchTopK, SpaceSaving, TDigest

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/patterns/p33/captured/capture.json"
SQL = ROOT / "sql/patterns/p33/cards.sql"
SEED = 20261215
EXPONENT = 1.13
FIRST_TAGS = ("#sun", "#ride", "#rain", "#park", "#tea", "#run", "#city", "#river")
EPSILON = DELTA = 0.01
K = 20
CAPACITY = 128
COMPRESSIONS = (40, 160)
BUCKETS = (50, 100, 200, 400, 800, 1600)


def zipf(rng: random.Random, n: int, distinct: int) -> list[str]:
    tags = [*FIRST_TAGS, *(f"#tag{rank:04}" for rank in range(len(FIRST_TAGS) + 1, distinct + 1))]
    return rng.choices(tags, weights=[r**-EXPONENT for r in range(1, distinct + 1)], k=n)


def latencies(rng: random.Random, n: int, slow_share: float) -> list[float]:
    return [
        round(rng.gauss(650, 32) if rng.random() < slow_share else rng.lognormvariate(4.4, 0.35), 4)
        for _ in range(n)
    ]


def toy() -> dict[str, object]:
    seed = SEED
    tags = zipf(random.Random(seed), 20, 32)
    hash_seed = seed + 4
    sketch = CountMin(8, 4, hash_seed)
    conservative = CountMin(8, 4, hash_seed, conservative=True)
    heap = SketchTopK(sketch, 3)
    exact: Counter[str] = Counter()
    rain_columns = sketch.columns("#rain")
    frames: list[dict[str, object]] = []
    for tag in tags:
        columns = sketch.columns(tag)
        before = [row[col] for row, col in zip(sketch.rows, columns, strict=True)]
        heap.add(tag)
        conservative.add(tag)
        exact[tag] += 1
        frames.append(
            {
                "tag": tag,
                "columns": columns,
                "before": before,
                "grid": [row.copy() for row in sketch.rows],
                "rain": [row[col] for row, col in zip(sketch.rows, rain_columns, strict=True)],
                "rain_exact": exact["#rain"],
                "rain_conservative": conservative.estimate("#rain"),
            }
        )
    # Keep the small digests' centroid means and weights for the walkthrough.
    values = latencies(random.Random(seed + 3), 20, 0.15)
    a, b = [digest(values[i : i + 10], 8) for i in (0, 10)]
    merged = a.merge(b)
    return {
        "n": len(tags),
        "width": sketch.width,
        "depth": sketch.depth,
        "rain_columns": rain_columns,
        "frames": frames,
        "heap": heap.top(),
        "exact": [(tag, exact[tag]) for tag in rank(exact, 3)],
        "digests": [
            [(round(mean, 2), weight) for mean, weight in d.centroids()] for d in (a, b, merged)
        ],
    }


def rank(counts: Counter[str], k: int) -> list[str]:
    return sorted(counts, key=lambda tag: (counts[tag], tag), reverse=True)[:k]


def combine_candidates(partitions: list[list[str]], exact: Counter[str], local_k: int):
    """Add the grids, union the local candidate lists, re-read them and keep the best K."""
    local = [SketchTopK(CountMin.sized(EPSILON, DELTA, SEED), local_k) for _ in partitions]
    for heap, tags in zip(local, partitions, strict=True):
        for tag in tags:
            heap.add(tag)
    merged = local[0].sketch.merge(local[1].sketch)
    candidates = {tag for heap in local for _, tag in heap.top()}
    best = sorted(candidates, key=lambda tag: (merged.estimate(tag), tag), reverse=True)[:K]
    return {
        "local_k": local_k,
        "candidates": len(candidates),
        "hits": len(set(rank(exact, K)) & set(best)),
        "missed": [tag for tag in rank(exact, K) if tag not in best],
    }


def frequencies(partitions: list[list[str]], *, mutate: bool) -> dict[str, object]:
    plain = [CountMin.sized(EPSILON, DELTA, SEED) for _ in partitions]
    conservative = [CountMin.sized(EPSILON, DELTA, SEED, conservative=True) for _ in partitions]
    candidates = [MisraGries(CAPACITY) for _ in partitions]
    space_saving = SpaceSaving(CAPACITY)
    heap = SketchTopK(CountMin(112, 3, SEED), K)
    exact = Counter(tag for partition in partitions for tag in partition)
    for i, tags in enumerate(partitions):
        for tag in tags:
            plain[i].add(tag)
            conservative[i].add(tag)
            candidates[i].add(tag)
            space_saving.add(tag)
            heap.add(tag)

    merged = plain[0] if mutate else plain[0].merge(plain[1])
    cu = conservative[0].merge(conservative[1])
    mg = candidates[0].merge(candidates[1])
    errors = [merged.estimate(tag) - count for tag, count in exact.items()]
    cu_errors = [cu.estimate(tag) - count for tag, count in exact.items()]
    ranked = rank(exact, len(exact))
    top = ranked[:K]
    heap_top = [tag for _, tag in heap.top()]
    tiny_top = sorted(exact, key=lambda tag: (heap.sketch.estimate(tag), tag), reverse=True)[:K]
    sized_top = sorted(exact, key=lambda tag: (merged.estimate(tag), tag), reverse=True)[:K]
    missed = next(tag for tag in reversed(top) if tag not in heap_top)
    extra = next(tag for tag in ranked[K:] if tag in heap_top)
    show = [top[K - 2], top[K - 1], missed, extra]
    show = list(dict.fromkeys(show))
    return {
        "epsilon": EPSILON,
        "delta": DELTA,
        "width": merged.width,
        "depth": merged.depth,
        "total": exact.total(),
        "distinct": len(exact),
        "bound": EPSILON * exact.total(),
        "plain_max": max(errors),
        "plain_min": min(errors),
        "cu_max": max(cu_errors),
        "cu_min": min(cu_errors),
        "over_bound": sum(error > EPSILON * exact.total() for error in errors),
        "k": K,
        "sized_scan_hits": len(set(top) & set(sized_top)),
        "lists": [combine_candidates(partitions, exact, n) for n in (K, 2 * K)],
        "tiny_width": heap.sketch.width,
        "tiny_depth": heap.sketch.depth,
        "exact": top,
        "heap": heap_top,
        "full_scan": tiny_top,
        "boundary": [
            {
                "tag": tag,
                "exact": exact[tag],
                "sketch": heap.sketch.estimate(tag),
                "exact_rank": ranked.index(tag) + 1,
                "heap_rank": heap_top.index(tag) + 1 if tag in heap_top else None,
                "full_scan_rank": tiny_top.index(tag) + 1 if tag in tiny_top else None,
            }
            for tag in show
        ],
        "missed": missed,
        "extra": extra,
        "heap_hits": len(set(top) & set(heap_top)),
        "scan_hits": len(set(top) & set(tiny_top)),
        "capacity": CAPACITY,
        "mg_decrements": mg.decrements,
        "mg_top_recalled": len(set(top) & mg.counters.keys()),
        "ss_top_recalled": len(set(top) & space_saving.counters.keys()),
        "ss_min": min(count for count, _ in space_saving.counters.values()),
        "ss_error": space_saving.counters[top[-1]][1],
    }


def digest(values: list[float], compression: int) -> TDigest:
    result = TDigest(compression)
    for value in values:
        result.add(value)
    return result


def exact_quantile(sorted_values: list[float], q: float) -> float:
    # Linear interpolation, matching DuckDB quantile_cont.
    index = (len(sorted_values) - 1) * q
    a, b = floor(index), ceil(index)
    return sorted_values[a] + (sorted_values[b] - sorted_values[a]) * (index - a)


def histogram(values: list[float]) -> list[int]:
    counts = [0] * (len(BUCKETS) + 1)
    for value in values:
        counts[bisect_left(BUCKETS, value)] += 1
    return counts


def histogram_quantile(counts: list[int], q: float) -> tuple[float, int, int, int, int]:
    target = sum(counts) * q
    lower = before = 0
    for upper, count in zip(BUCKETS, counts, strict=False):
        if before + count >= target and count:
            return lower + (upper - lower) * (target - before) / count, lower, upper, before, count
        lower, before = upper, before + count
    return float(BUCKETS[-1]), BUCKETS[-1], BUCKETS[-1], before, counts[-1]


def quantiles(partitions: list[list[float]], *, mutate: bool) -> dict[str, object]:
    all_values = sorted(value for part in partitions for value in part)
    summaries: list[dict[str, object]] = []
    for compression in COMPRESSIONS:
        a, b = [digest(part, compression) for part in partitions]
        merged = a.merge(b)
        for q in (0.5, 0.99) if compression == COMPRESSIONS[0] else (0.5, 0.99, 0.999):
            exact = exact_quantile(all_values, q)
            estimate = (a.quantile(q) + b.quantile(q)) / 2 if mutate else merged.quantile(q)
            summaries.append(
                {
                    "compression": compression,
                    "q": q,
                    "exact": round(exact, 2),
                    "estimate": round(estimate, 2),
                    "value_error": round(round(estimate, 2) - round(exact, 2), 2),
                    "rank_error_pp": round(
                        100 * (bisect_right(all_values, estimate) / len(all_values) - q), 4
                    ),
                    "centroids": len(merged.centroids()),
                }
            )

    local = [round(exact_quantile(sorted(part), 0.99), 2) for part in partitions]
    sizes = [len(part) for part in partitions]
    counts = [sum(pair) for pair in zip(*(histogram(part) for part in partitions), strict=True)]
    estimate, lower, upper, before, inside = histogram_quantile(counts, 0.99)
    return {
        "rows": summaries,
        "local": local,
        "sizes": sizes,
        "average": round(sum(local) / 2, 3),
        "weighted_average": round(
            sum(q * n for q, n in zip(local, sizes, strict=True)) / sum(sizes), 3
        ),
        "histogram": {
            "bounds": BUCKETS,
            "counts": counts,
            "estimate": round(estimate, 2),
            "value_error": round(
                round(estimate, 2) - round(exact_quantile(all_values, 0.99), 2), 2
            ),
            "lower": lower,
            "upper": upper,
            "before": before,
            "inside": inside,
            "rank": ceil(0.99 * len(all_values)),
        },
    }


def duckdb_results(tags: list[list[str]], times: list[list[float]]) -> dict[str, object]:
    parts = re.split(r"^-- step: (\w+)\n", SQL.read_text(), flags=re.MULTILINE)
    statements = {name: sql.strip() for name, sql in zip(parts[1::2], parts[2::2], strict=True)}
    with duckdb.connect(config={"threads": 1}) as conn:
        conn.execute("CREATE TABLE events(tag VARCHAR, latency_ms DOUBLE)")
        for tag_part, latency_part in zip(tags, times, strict=True):
            conn.execute(
                "INSERT INTO events SELECT unnest(?::VARCHAR[]), unnest(?::DOUBLE[])",
                [tag_part, latency_part],
            )
        version = conn.execute("SELECT version()").fetchone()
        top = conn.execute(statements["top_k"]).fetchone()
        qs = conn.execute(statements["quantiles"]).fetchone()
        assert version is not None and top is not None and qs is not None
        return {
            "version": version[0],
            "top_k": top[0],
            "exact_top_k": top[1],
            "top_hits": len(set(top[0]) & set(top[1])),
            "exact_p99": round(qs[0], 2),
            "p99": round(qs[1], 2),
            "sql": statements,
        }


def sizing(distinct: int) -> dict[str, int | float]:
    sketch = CountMin.sized(EPSILON, DELTA, SEED)
    rate, seconds, shards = 50_000, 60, 32
    n = rate * seconds
    table_bytes = sketch.width * sketch.depth * 8
    tight = CountMin.sized(EPSILON / 10, DELTA, SEED)
    return {
        "rate": rate,
        "seconds": seconds,
        "shards": shards,
        "n": n,
        "bound": EPSILON * n,
        "table_bytes": table_bytes,
        "wire_bytes": shards * table_bytes,
        "histogram_bytes": (len(BUCKETS) + 1) * 8,
        "candidate_bytes": CAPACITY * 16,
        "distinct": distinct,
        "exact_bytes": distinct * 16,
        "worst_exact_bytes": n * 16,
        "raw_latency_bytes": n * 8,
        "tight_width": tight.width,
        "tight_table_bytes": tight.width * tight.depth * 8,
        "tight_bound": n // 1000,
    }


def main(mutate: bool = False) -> int:
    sizes = (60_000, 15_000)
    tag_rng, latency_rng = random.Random(SEED), random.Random(SEED + 1)
    tags = [zipf(tag_rng, size, 2048) for size in sizes]
    times = [
        latencies(latency_rng, size, share)
        for size, share in zip(sizes, (0.003, 0.06), strict=True)
    ]
    measured = frequencies(tags, mutate=mutate)
    result = {
        "seed": SEED,
        "zipf_exponent": EXPONENT,
        "toy": toy(),
        "frequencies": measured,
        "quantiles": quantiles(times, mutate=mutate),
        "engine": duckdb_results(tags, times),
        "sizing": sizing(len(set(tags[0]) | set(tags[1]))),
    }
    out = ROOT / "results/p33/mutant-p33.json" if mutate else OUT
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {out.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    import sys

    raise SystemExit(main("--mutate" in sys.argv))
