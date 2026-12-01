"""Invariants of the committed Kafka run (make capture-kafka). KAFKA_CAPTURE=<dir>: another run."""

import csv
import json
import os
import re
from pathlib import Path
from typing import Any

import pytest

from sdde.capture import kafka

ROOT = Path(__file__).parents[2]
CASE = ROOT / "data" / "kafka-partitions-offsets-groups"
FOLDER = Path(os.environ.get("KAFKA_CAPTURE") or CASE / "captured")
# Worked out apart from the capture, as Java does it: (murmur2(customer_id) & 0x7fffffff) % 3.
PARTITION_OF = {
    "cus_014": 0,
    "cus_038": 1,
    "cus_007": 1,
    "cus_023": 1,
    "cus_004": 1,
    "cus_009": 2,
    "cus_012": 2,
    "cus_006": 2,
}
RUNS = ("process_then_commit", "commit_then_process")


@pytest.fixture(scope="module")
def run() -> dict[str, Any]:
    return json.loads((FOLDER / "kafka.json").read_text("utf-8"))


def offsets(events: list[dict[str, Any]], member: str, op: str) -> list[tuple[int, int]]:
    return [
        (e["partition"], e["offset"]) for e in events if e["member"] == member and e["op"] == op
    ]


def test_the_orders_sent_are_the_first_nine_generated_rows(run: dict[str, Any]) -> None:
    with (ROOT / "data/orders/generated/orders.csv").open(encoding="utf-8", newline="") as f:
        source = list(csv.DictReader(f))[:9]
    fields = ("order_id", "customer_id", "amount", "currency", "status")
    assert [[o[k] for k in fields] for o in run["orders"]] == [
        [r[k] for k in fields] for r in source
    ]


def test_a_key_always_goes_to_the_same_partition(run: dict[str, Any]) -> None:
    assert run["topic"]["partitions"] == 3
    assert {(o["customer_id"], o["partition"]) for o in run["orders"]} == set(PARTITION_OF.items())


def test_offsets_are_dense_from_zero_in_each_partition_in_send_order(run: dict[str, Any]) -> None:
    for partition in range(3):
        got = [o["offset"] for o in run["orders"] if o["partition"] == partition]
        assert got == list(range(len(got))) and got, partition


@pytest.mark.parametrize("name", RUNS)
def test_two_members_share_three_partitions_and_the_survivor_takes_all(
    run: dict[str, Any], name: str
) -> None:
    owners = run["runs"][name]["assignments"]
    assert owners["before"] == {"a": [0, 1], "b": [2]}
    assert owners["after"] == {"b": [0, 1, 2]}
    steps = run["runs"][name]["broker"]
    assert [r["member"] for r in steps["commit"]] == ["a", "a", "b"]
    assert [r["member"] for r in steps["rebalance"]] == ["b", "b", "b"]


@pytest.mark.parametrize("name", RUNS)
def test_every_commit_is_a_manual_commit_the_broker_then_reports(
    run: dict[str, Any], name: str
) -> None:
    assert run["group"]["enable_auto_commit"] is False
    assert [r["committed"] for r in run["runs"][name]["broker"]["read"]] == [None, None, None]
    assert [r["committed"] for r in run["runs"][name]["broker"]["commit"]][::2] == [1, 1]


def test_commit_after_processing_redelivers_exactly_the_uncommitted_range(
    run: dict[str, Any],
) -> None:
    events = run["runs"]["process_then_commit"]["events"]
    committed = run["runs"]["process_then_commit"]["broker"]["rebalance"][1]["committed"]
    done_a = offsets(events, "a", "process")
    done_b = offsets(events, "b", "process")
    uncommitted = [(1, n) for n in range(committed, max(o for p, o in done_a if p == 1) + 1)]
    assert committed == 1 and uncommitted == [(1, 1)]
    assert sorted(set(done_a) & set(done_b)) == uncommitted
    assert sorted(done_a + done_b) == sorted(
        [(o["partition"], o["offset"]) for o in run["orders"]] + uncommitted
    )


def test_commit_before_processing_loses_exactly_the_skipped_range(run: dict[str, Any]) -> None:
    events = run["runs"]["commit_then_process"]["events"]
    committed = run["runs"]["commit_then_process"]["broker"]["rebalance"][1]["committed"]
    done = offsets(events, "a", "process") + offsets(events, "b", "process")
    produced = {(o["partition"], o["offset"]) for o in run["orders"]}
    processed_by_a = max(o for p, o in offsets(events, "a", "process") if p == 1)
    skipped = {(1, n) for n in range(processed_by_a + 1, committed)}
    assert committed == 2 and skipped == {(1, 1)}
    assert produced - set(done) == skipped
    assert len(done) == len(set(done))


@pytest.mark.parametrize("name", RUNS)
def test_the_broker_lag_is_log_end_minus_committed_and_ends_at_zero(
    run: dict[str, Any], name: str
) -> None:
    broker = run["runs"][name]["broker"]
    assert [r["log_end"] for r in broker["commit"]] == [2, 4, 3]
    assert [r["lag"] for r in broker["commit"]] == [1, 3, 2]
    assert [r["lag"] for r in broker["before_kill"]] == (
        [1, 3, 2] if name == "process_then_commit" else [1, 2, 2]
    )
    for rows in broker.values():
        for row in rows:
            if row["committed"] is not None:
                assert row["lag"] == row["log_end"] - row["committed"]
    assert [r["lag"] for r in broker["end"]] == [0, 0, 0]


def test_the_trace_names_the_run_it_describes(run: dict[str, Any]) -> None:
    trace = json.loads((FOLDER / "traces" / "kafka-group.json").read_text("utf-8"))
    assert [s["id"] for s in trace["steps"]] == [
        "append",
        "assign",
        "read",
        "commit",
        "rebalance",
        "replay",
        "drain",
        "loss",
        "takeover",
        "skip",
        "drain-first",
    ]
    assert trace == kafka.trace(run)
    assert trace["captured"] == run["captured"]
    assert trace["engine"] == run["engine"]


def test_versions_command_and_pinned_image_are_recorded_without_machine_paths(
    run: dict[str, Any],
) -> None:
    assert {e["name"]: e["version"] for e in run["engine"]}["apache/kafka"] == "4.4.0"
    assert run["captured"]["command"] == "make capture-kafka"
    assert run["image"] in (ROOT / "docker-compose.yml").read_text("utf-8")
    assert "@sha256:" in run["image"]
    for path in FOLDER.rglob("*.json"):
        assert not re.search(r"[A-Za-z]:[\\/]|/home/|/Users/", path.read_text("utf-8")), path.name
