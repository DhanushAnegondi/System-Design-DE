"""P33 summary guarantees, partition reductions and the published DuckDB results."""

from __future__ import annotations

import json
import os
import random
import subprocess
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

from sdde.stream_summaries import CountMin, MisraGries, SpaceSaving, TDigest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/capture_p33.py"
OUT = ROOT / "data/patterns/p33/captured/capture.json"


@pytest.fixture(scope="module")
def published() -> dict[str, Any]:
    path = Path(os.environ.get("SDDE_CAPTURE", str(OUT)))
    return json.loads(path.read_text(encoding="utf-8"))


def test_count_min_merge_and_conservative_bounds() -> None:
    tags = random.Random(33).choices(list("abcdefghijklmnopqrstuvwxyz"), k=500)
    counts = Counter(tags)
    plain = CountMin.sized(0.2, 0.02, 33)
    assert (plain.width, plain.depth) == (14, 4)
    conservative = CountMin(plain.width, plain.depth, 33, conservative=True)
    split = [CountMin(plain.width, plain.depth, 33) for _ in range(2)]
    split_cu = [CountMin(plain.width, plain.depth, 33, conservative=True) for _ in range(2)]
    for i, tag in enumerate(tags):
        plain.add(tag)
        conservative.add(tag)
        split[i % 2].add(tag)
        split_cu[i % 2].add(tag)
    assert plain.rows == split[0].merge(split[1]).rows
    merged_cu = split_cu[0].merge(split_cu[1])
    for key in [*counts, "missing"]:
        assert counts[key] <= conservative.estimate(key) <= plain.estimate(key)
        assert counts[key] <= merged_cu.estimate(key) <= plain.estimate(key)
    with pytest.raises(ValueError, match="settings differ"):
        plain.merge(CountMin(plain.width, plain.depth, 34))
    with pytest.raises(ValueError, match="settings differ"):
        plain.merge(conservative)


def test_frequency_summary_intervals_and_merge() -> None:
    tags = list("bbcddceabbded") * 7 + list("baababdabdbabb") * 8
    exact = Counter(tags)
    ss = SpaceSaving(3)
    parts = [MisraGries(3), MisraGries(3)]
    for i, tag in enumerate(tags):
        parts[i % 2].add(tag)
        ss.add(tag)
    mg = parts[0].merge(parts[1])
    assert len(mg.counters) <= 3
    assert 0 < mg.decrements <= len(tags) / 4
    for key, count in exact.items():
        assert mg.counters[key] <= count <= mg.counters[key] + mg.decrements
        if key in ss.counters:
            estimate, error = ss.counters[key]
            assert estimate - error <= count <= estimate
        else:
            assert count <= min(n for n, _ in ss.counters.values())


def test_grids_with_another_seed_can_undercount_when_added() -> None:
    old, new = CountMin(8, 4, 1), CountMin(8, 4, 100)
    for _ in range(50):
        old.add("#rain")
        new.add("#rain")
    mixed = CountMin(8, 4, 1)
    mixed.rows = [
        [a + b for a, b in zip(x, y, strict=True)] for x, y in zip(old.rows, new.rows, strict=True)
    ]
    assert mixed.estimate("#rain") < 100
    with pytest.raises(ValueError, match="settings differ"):
        old.merge(new)


def test_digest_keeps_weight_and_extrema() -> None:
    a, b = TDigest(80), TDigest(80)
    for n in range(2000):
        (a if n % 2 else b).add(float(n))
    combined = a.merge(b)
    assert sum(weight for _, weight in combined.centroids()) == combined.weight == 2000
    assert len(combined.centroids()) < 80
    assert combined.quantile(0) == 0 and combined.quantile(1) == 1999
    estimates = [combined.quantile(q / 100) for q in range(101)]
    assert estimates == sorted(estimates)
    assert combined.quantile(0.5) == pytest.approx(999.5, abs=8)
    assert combined.quantile(0.99) == pytest.approx(1979.01, abs=2)
    assert TDigest(80).merge(combined).quantile(0.99) == pytest.approx(1979.01, abs=2)
    with pytest.raises(ValueError, match="compressions differ"):
        a.merge(TDigest(81))


def test_walkthrough_and_count_budget(published: dict[str, Any]) -> None:
    toy = published["toy"]
    fourth = toy["frames"][3]
    assert fourth["tag"] == "#run" and fourth["rain"] == [2, 2, 3, 3]
    final = toy["frames"][-1]
    assert len(toy["frames"]) == 20
    assert final["rain"] == [5, 8, 7, 10]
    assert final["rain_exact"] == final["rain_conservative"] == 4
    assert toy["exact"] == [["#sun", 4], ["#rain", 4], ["#park", 4]]
    assert toy["heap"] == [[5, "#rain"], [5, "#park"], [4, "#sun"]]
    assert toy["digests"][2][0] == [68.16, 2]
    assert sum(pair[1] for pair in toy["digests"][2]) == 20
    f = published["frequencies"]
    assert f["plain_min"] == f["cu_min"] == 0
    assert f["cu_max"] == 329 < f["plain_max"] == 416 < f["bound"] == 750
    assert f["over_bound"] == 0
    assert f["heap_hits"] == 17 and f["scan_hits"] == 16
    assert f["missed"] == "#tag0022" and f["extra"] == "#tag0021"
    assert f["mg_decrements"] == 289
    assert f["mg_top_recalled"] == f["ss_top_recalled"] == 20
    assert f["sized_scan_hits"] == 20
    assert f["lists"] == [
        {"local_k": 20, "candidates": 21, "hits": 19, "missed": ["#tag0022"]},
        {"local_k": 40, "candidates": 44, "hits": 20, "missed": []},
    ]
    s = published["sizing"]
    assert s["exact_bytes"] == 2014 * 16 and s["worst_exact_bytes"] == 3_000_000 * 16
    assert (s["tight_width"], s["tight_table_bytes"], s["tight_bound"]) == (2719, 108760, 3000)


def test_latency_reductions_and_duckdb(published: dict[str, Any]) -> None:
    qs = published["quantiles"]
    assert qs["sizes"] == [60000, 15000] and qs["local"] == [193.12, 679.29]
    assert qs["average"] == 436.205 and qs["weighted_average"] == 290.354
    rows = qs["rows"]
    assert [r["centroids"] for r in rows] == [24, 24, 96, 96, 96]
    assert [r["estimate"] for r in rows] == [82.1, 519.21, 81.99, 628.88, 700.15]
    assert rows[3]["value_error"] == -6.80 and rows[4]["rank_error_pp"] == 0.0053
    h = qs["histogram"]
    assert h["rank"] == 74250 and h["before"] == 73919 and h["inside"] == 1081
    assert h["estimate"] == round(400 + 400 * (74250 - 73919) / 1081, 2)
    assert h["value_error"] == -113.20
    engine = published["engine"]
    assert engine["version"] == "v2.0.1"
    assert engine["exact_p99"] == rows[3]["exact"] == 635.68
    assert engine["p99"] == 635.31 and engine["top_hits"] == 20
    assert engine["exact_top_k"] == published["frequencies"]["exact"]


def test_capture_reruns_byte_identically() -> None:
    first = OUT.read_bytes()
    subprocess.run([sys.executable, str(SCRIPT)], cwd=ROOT, check=True, capture_output=True)
    assert OUT.read_bytes() == first
