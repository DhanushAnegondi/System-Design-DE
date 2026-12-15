"""Regression tests for TTL boundaries, filter rotation and G21 accounting."""

import json
import os
import sys
from pathlib import Path

from sdde.event_dedup import BloomFilter, ExactWindow, bloom_shape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/patterns/g21/captured/capture.json"
EVIDENCE = Path(os.environ.get("SDDE_CAPTURE", str(OUT)))
sys.path.insert(0, str(ROOT / "scripts"))

from capture_g21 import capture, default_max_parallelism  # noqa: E402


def test_ttl_is_measured_from_acceptance_and_reads_do_not_extend_it() -> None:
    window = ExactWindow(seconds=10)
    assert window.accept(0, 7)
    assert not window.accept(9, 7)
    assert window.accept(10, 7)
    assert not window.accept(19, 7)
    assert window.accept(20, 7)
    assert window.peak_keys == 1


def test_rotation_forgets_the_old_filter_and_seen_keys_remain_positive() -> None:
    bloom = BloomFilter(360_000, 0.0001)
    assert (bloom.bits, bloom.hashes, len(bloom.payload)) == (6_901_243, 13, 862_656)
    assert bloom.accept(7)
    assert not bloom.accept(7)
    assert not BloomFilter(360_000, 0.0001).might_contain(7)
    assert bloom_shape(3_600_000_000, 0.0001) == (69_012_420_318, 13)


def test_accounting_keeps_repeat_misses_separate_from_false_drops() -> None:
    data = json.loads(EVIDENCE.read_bytes())
    assert data["events"] == data["rate"] * data["seconds"] == 1_080_000
    assert data["duplicates"] == data["events"] * 2 // 100
    assert data["originals"] + data["duplicates"] == data["events"]
    for row in [*data["exact"], data["bloom"]]:
        assert row["missed"] + row["caught"] == data["duplicates"]
    assert [(row["missed"], row["peak_keys"]) for row in data["exact"]] == [
        (3134, 29518),
        (412, 353018),
        (49, 705649),
    ]
    for row in data["exact"]:
        assert row["false_drops"] == 0
        assert row["packed_bytes"] == row["peak_keys"] * data["packed_bytes_per_key"]
    assert data["bloom"]["false_drops"] == 10
    assert data["bloom"]["probe_hits"] == 17
    # The observed probe rate sits next to what the formula predicts at that fill.
    assert data["bloom"]["probe_inserted"] == 352_797 < data["bloom"]["capacity"]
    expected = data["bloom"]["probe_expected_rate"] * data["bloom"]["probe_count"]
    assert abs(data["bloom"]["probe_hits"] - expected) < 3 * expected**0.5
    assert data["lake"]["unique_ids"] == data["originals"]
    assert data["lake"]["duplicate_rows_removed"] == data["duplicates"]


def test_state_budgets_are_rate_times_window_times_bytes() -> None:
    sizing = json.loads(EVIDENCE.read_bytes())["sizing"]
    for row in sizing["windows"]:
        keys = sizing["rate"] * row["seconds"]
        assert row["keys"] == keys
        assert row["id_bytes"] == keys * sizing["id_bytes"]
        assert row["heap_bytes"] == keys * sizing["heap_bytes_per_key"]
        assert row["rocks_bytes"] == keys * sizing["rocks_bytes_per_key"]
        assert row["rocks_bytes_per_task"] * sizing["tasks"] == row["rocks_bytes"]
        assert row["rocks_bytes_per_partition"] * sizing["partitions"] == row["rocks_bytes"]
    assert [row["restore_seconds"] for row in sizing["windows"]] == [192.0, 4608.0]


def test_default_key_groups_load_some_tasks_more_than_others() -> None:
    sizing = json.loads(EVIDENCE.read_bytes())["sizing"]
    default, chosen = sizing["key_groups"]
    assert default["max_parallelism"] == default_max_parallelism(60) == 128
    assert (default["fewest_groups"], default["most_groups"], default["tasks_with_most"]) == (
        2,
        3,
        8,
    )
    assert default["busiest_deliveries_per_second"] == 23_438
    assert default["busiest_rocks_bytes"] == 2_700_000_000
    assert chosen["max_parallelism"] % sizing["tasks"] == 0
    assert chosen["fewest_groups"] == chosen["most_groups"] == 16
    assert chosen["busiest_rocks_bytes"] == sizing["windows"][0]["rocks_bytes_per_task"]


def test_the_ledger_grows_by_billions_of_rows_a_day() -> None:
    assert json.loads(EVIDENCE.read_bytes())["sizing"]["ledger"] == {
        "new_ids_per_second": 980_000,
        "rows_per_day": 84_672_000_000,
        "id_bytes_per_day": 1_354_752_000_000,
        "index_entries_per_hour": 3_528_000_000,
    }


def test_the_walkthrough_distinguishes_false_drops_and_expiry() -> None:
    cases = json.loads(EVIDENCE.read_bytes())["examples"]
    assert cases["false_positive"]["age"] == 0
    assert cases["false_positive"]["exact_accepts"] and not cases["false_positive"]["bloom_accepts"]
    boundary = cases["boundary"]
    assert boundary["second"] // 3600 > (boundary["second"] - boundary["age"]) // 3600
    assert not boundary["exact_accepts"] and boundary["bloom_accepts"]
    assert cases["expired"]["age"] >= 3600
    assert cases["expired"]["exact_accepts"] and cases["expired"]["bloom_accepts"]


def test_seeded_rerun_is_byte_identical() -> None:
    assert (json.dumps(capture(), indent=2) + "\n").encode() == OUT.read_bytes()
