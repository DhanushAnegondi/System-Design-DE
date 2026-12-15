"""P32 HyperLogLog: our sketch and the committed run.

Expected values are worked by hand in comments, from Flajolet et al. (2007), Figure 3, and from
the fixed input of content/claims/p32.md.

`SDDE_CAPTURE=results/p32/mutant-p32.json` points the capture tests at the mutated run, which must
fail them.
"""

import hashlib
import json
import math
import os
import random
import sys
from pathlib import Path
from typing import Any

import pytest

from sdde import hll

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p32" / "captured" / "capture.json"
sys.path.insert(0, str(ROOT / "scripts"))

import capture_p32  # noqa: E402


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


# The register is the first p bits; the rank is the position of the first 1-bit in the other 64 - p.
@pytest.mark.parametrize(
    ("bits", "register", "rank"),
    [
        ("0001" + "1" + "0" * 59, 1, 1),
        ("0110" + "01" + "0" * 58, 6, 2),
        ("1011" + "001" + "1" * 57, 11, 3),
        ("1111" + "0" * 60, 15, 61),  # no 1-bit at all: 60 zeros, rank 61
    ],
)
def test_place_reads_the_register_and_the_rank(bits: str, register: int, rank: int) -> None:
    assert hll.place(int(bits, 2), 4) == (register, rank)


def test_the_hash_is_the_first_eight_bytes_of_sha256() -> None:
    assert hll.hash64("r-1869") == int(hashlib.sha256(b"r-1869").hexdigest()[:16], 16)


def test_alpha_is_the_papers_constant() -> None:
    assert (hll.alpha(16), hll.alpha(32), hll.alpha(64)) == (0.673, 0.697, 0.709)
    assert hll.alpha(16384) == pytest.approx(0.7213 / (1 + 1.079 / 16384))


def test_estimate_uses_linear_counting_at_or_under_two_and_a_half_m() -> None:
    # Monday's registers. Sum of 2^-M: five 0s give 5, six 1s give 3, three 2s give 0.75,
    # two 3s give 0.25: 9. Raw: 0.673 * 16 * 16 / 9 = 19.1431, under 2.5 * 16 = 40,
    # with 5 empty: 16 * ln(16 / 5) = 18.6104.
    out = hll.estimate([1, 1, 3, 1, 1, 0, 2, 0, 0, 1, 0, 3, 0, 1, 2, 2])
    assert out["raw"] == pytest.approx(19.14311, abs=1e-5)
    assert (out["empty"], out["used"]) == (5, "linear counting")
    assert out["estimate"] == pytest.approx(16 * math.log(16 / 5))


def test_estimate_keeps_the_harmonic_mean_above_two_and_a_half_m_or_with_no_empty_register() -> (
    None
):
    # All 16 registers at 3: 0.673 * 256 / (16 / 8) = 86.144, over 40.
    assert hll.estimate([3] * 16) == {
        "raw": pytest.approx(86.144),
        "empty": 0,
        "used": "harmonic mean",
        "estimate": pytest.approx(86.144),
    }
    # All at 1: raw 0.673 * 256 / 8 = 21.536, under 40, but no register is empty, so it stays.
    assert hll.estimate([1] * 16)["used"] == "harmonic mean"


def test_merge_keeps_the_larger_rank_and_refuses_another_size() -> None:
    assert hll.merge([0, 3, 1, 2], [2, 1, 1, 0]) == [2, 3, 1, 2]
    with pytest.raises(ValueError, match="different sizes"):
        hll.merge([0] * 16, [0] * 32)
    with pytest.raises(ValueError, match="different p"):
        hll.Sketch(4).union(hll.Sketch(5))


def test_a_merged_sketch_is_the_sketch_of_the_union_and_merging_twice_changes_nothing() -> None:
    pick = random.Random(7)
    a = [f"u{pick.randint(1, 5000)}" for _ in range(3000)]
    b = [f"u{pick.randint(2500, 9000)}" for _ in range(3000)]
    sa, sb = hll.Sketch(10).update(a), hll.Sketch(10).update(b)
    assert sa.union(sb).registers == hll.Sketch(10).update(a + b).registers
    assert sa.union(sb).registers == sb.union(sa).registers
    assert sa.union(sa).registers == sa.registers


def test_a_repeat_changes_no_register() -> None:
    sketch = hll.Sketch(4)
    first = sketch.add("r-0412")
    again = sketch.add("r-0412")
    assert (again["before"], again["rank"], sketch.registers[again["register"]]) == (
        first["rank"],
    ) * 3


def test_the_standard_error_of_16384_registers_is_under_one_percent() -> None:
    assert hll.standard_error(16384) == pytest.approx(1.04 / 128)  # 0.8125%


# The committed run.


def test_small_run_is_two_days_in_lisbon(cap: Any) -> None:
    small = cap["small"]
    assert (small["p"], small["m"]) == (4, 16)
    assert [(small[d]["opens"], small[d]["exact"]) for d in ("monday", "tuesday")] == [
        (34, 14),
        (25, 12),
    ]
    # 7 riders came both days: 14 + 12 = 26 counts them twice; the union is 19.
    assert (small["summed_days"], small["union"]["exact"], small["intersection"]["exact"]) == (
        26,
        19,
        7,
    )


def test_small_run_registers_follow_every_add(cap: Any) -> None:
    for day in ("monday", "tuesday"):
        registers = [0] * 16
        for add in cap["small"][day]["adds"]:
            assert hll.place(int(add["hash"], 2), 4) == (add["register"], add["rank"])
            assert add["before"] == registers[add["register"]]
            registers[add["register"]] = max(add["before"], add["rank"])
            assert add["after"] == registers[add["register"]]
        assert registers == cap["small"][day]["registers"]


def test_small_run_union_is_the_registerwise_max(cap: Any) -> None:
    small = cap["small"]
    assert small["union"]["registers"] == hll.merge(
        small["monday"]["registers"], small["tuesday"]["registers"]
    )
    assert small["union"]["estimate"] == hll.estimate(small["union"]["registers"])


def test_week_merge_in_duckdb_equals_the_python_merge(cap: Any) -> None:
    for row in cap["week"]["weekly"]:
        assert row["sql_estimate"] == pytest.approx(row["python_estimate"], rel=1e-12), row[
            "country"
        ]


def test_week_sums_of_days_overcount(cap: Any) -> None:
    week = cap["week"]
    for row in week["weekly"]:
        assert row["summed_days"] > 2 * row["exact"], row["country"]
    assert (
        week["all"]["summed_countries"] > week["all"]["exact"]
    )  # travellers count in two countries


def test_week_estimates_stay_within_three_standard_errors(cap: Any) -> None:
    week = cap["week"]
    bound = 3 * week["standard_error"]  # 2.44%
    for row in week["daily"] + week["weekly"]:
        assert abs(row["ours"] - row["exact"]) / row["exact"] < bound, row


def test_week_shape(cap: Any) -> None:
    week = cap["week"]
    assert (week["p"], week["m"], week["bytes_6_bit"]) == (14, 16384, 12288)
    assert [len([r for r in week["daily"] if r["country"] == c]) for c in ("ES", "FR", "PT")] == [
        7,
        7,
        7,
    ]
    # Under 2.5 * 16,384 = 40,960 the estimate counts empty registers.
    for row in week["daily"]:
        assert row["used"] == ("linear counting" if row["ours"] <= 40960 else "harmonic mean"), row


def test_a_small_overlap_is_lost_in_the_error_of_the_union(cap: Any) -> None:
    big, small = cap["week"]["overlaps"]
    assert abs(big["estimate"] - big["exact"]) / big["exact"] < 0.05
    assert abs(small["estimate"] - small["exact"]) / small["exact"] > 0.2
    for row in (big, small):
        assert row["estimate"] == row["estimate_a"] + row["estimate_b"] - row["estimate_union"]


def test_the_cards_file_names_each_step_the_run_executes(cap: Any) -> None:
    assert list(cap["sql"]) == [
        "schema",
        "engine_daily",
        "summed_days",
        "engine_week",
        "merge_week",
    ]
    assert cap["sql"] == capture_p32.steps()
    assert "16384" in cap["sql"]["merge_week"] and "2.5 * 16384" in cap["sql"]["merge_week"]


def test_a_rerun_writes_the_committed_file() -> None:
    fresh = json.dumps(capture_p32.capture(), indent=1) + "\n"
    assert fresh == CAPTURE.read_text(encoding="utf-8")
