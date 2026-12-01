"""P16 capture and simulations. Events are (bike, sequence, status); expected values are worked by
hand from the claim sheet's capture plan and practice."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import ordering as o

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p16" / "captured" / "capture.json"
BIKES = ("b1", "b2", "b3")


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def names(requests: list[list[o.Event]]) -> list[list[str]]:
    return [[f"{e[0]}#{e[1]}" for e in request] for request in requests]


def test_naive_packing_reorders_one_bike() -> None:
    sent, stored = o.naive(o.OUTBOX, size=4, fails_first={("b1", 1)})
    assert names(sent) == [["b1#1", "b2#1", "b1#2", "b3#1"], ["b1#3", "b2#2"], ["b1#1"]]
    assert [e[1] for e in stored if e[0] == "b1"] == [2, 3, 1]
    assert o.last_wins(stored)["b1"] == (1, "unlocked")


def test_one_event_per_key_per_request() -> None:
    sent, stored = o.one_per_key(o.OUTBOX, size=4, fails_first={("b1", 1)})
    assert names(sent) == [["b1#1", "b2#1", "b3#1"], ["b1#1", "b2#2"], ["b1#2"], ["b1#3"]]
    assert [e[1] for e in stored if e[0] == "b1"] == [1, 2, 3]
    clean, _ = o.one_per_key(o.OUTBOX, size=4, fails_first=set())
    assert names(clean) == [["b1#1", "b2#1", "b3#1"], ["b1#2", "b2#2"], ["b1#3"]]


def test_apply_only_the_next_number() -> None:
    steps = o.next_only([("b1", 2, "locked"), ("b1", 3, "repair"), ("b1", 1, "unlocked")])
    assert steps == [
        {"arrived": 2, "applied": [], "held": [2]},
        {"arrived": 3, "applied": [], "held": [2, 3]},
        {"arrived": 1, "applied": [1, 2, 3], "held": []},
    ]


def test_each_bike_keeps_one_partition_and_its_order(cap: Any) -> None:
    records = cap["order"]["records"]
    assert len(records) == 9 and cap["order"]["partitions"] == 3
    assert cap["producer_config"]["enable.idempotence"] is True
    assert cap["kafka"]["librdkafka"].startswith("2.16.")
    for bike in BIKES:
        mine = sorted((r for r in records if r[2] == bike), key=lambda r: r[:2])
        assert len({r[0] for r in mine}) == 1, bike
        assert [r[3] for r in mine] == [1, 2, 3], bike


def test_batches_read_from_the_broker_log(cap: Any) -> None:
    per_partition: dict[str, int] = {}
    for r in cap["order"]["records"]:
        per_partition[str(r[0])] = per_partition.get(str(r[0]), 0) + 1
    for run in ("one_per_batch", "long_linger"):
        batches = cap["packing"][run]["batches"]
        assert {p: sum(counts) for p, counts in batches.items()} == per_partition, run
    assert all(c == 1 for cs in cap["packing"]["one_per_batch"]["batches"].values() for c in cs)
    assert max(c for cs in cap["packing"]["long_linger"]["batches"].values() for c in cs) > 1


def test_receivers(cap: Any) -> None:
    resend = cap["resend"]
    steps = resend["steps"]  # [partition, offset, bike, seq, status, what the checked receiver did]
    assert len(steps) == 14
    b1 = [s[3:] for s in steps if s[2] == "b1"]
    assert b1 == [
        [1, "unlocked", "applied"],
        [2, "locked", "applied"],
        [3, "repair", "applied"],
        [1, "unlocked", "stale"],
        [3, "repair", "duplicate"],
        [3, "locked", "conflict"],
        [4, "retired", "applied"],
        [2, "locked", "stale"],
    ]
    others = [s[5] for s in steps if s[2] != "b1"]
    assert others == ["applied"] * 6
    assert resend["checked"] == [["b1", 4, "retired"], ["b2", 3, "unlocked"], ["b3", 3, "unlocked"]]
    assert resend["last_wins"] == [
        ["b1", 2, "locked"],
        ["b2", 3, "unlocked"],
        ["b3", 3, "unlocked"],
    ]
    assert [row[2:] for row in resend["held"]] == [["b1", 3, "locked"]]


def test_oversized_record_leaves_a_hole(cap: Any) -> None:
    hole = cap["hole"]
    assert [d["seq"] for d in hole["deliveries"]] == [1, 2, 3]
    by_seq = {d["seq"]: d for d in hole["deliveries"]}
    assert by_seq[2]["error"] == "MSG_SIZE_TOO_LARGE"
    assert by_seq[1]["error"] is None and by_seq[3]["error"] is None
    assert [row[1] for row in hole["log"]] == [1, 3]


def test_practice_with_the_sequence_check(cap: Any) -> None:
    checked = cap["practice"]["checked_on_naive_arrival"]
    assert checked["steps"] == [[2, "applied"], [3, "applied"], [1, "stale"]]
    assert checked["row"] == [["b1", 3, "repair"]]


def test_simulations_are_labelled(cap: Any) -> None:
    sim = cap["simulation"]
    assert sim["captured"] is False
    swap = sim["retry_swap"]
    assert [e[1] for e in swap["log"]] == [3, 1, 2]
    assert swap["last_wins"] == [2, "locked"]
    assert [e[1] for e in sim["naive"]["stored"] if e[0] == "b1"] == [2, 3, 1]
    assert len(sim["one_per_key"]["requests"]) == 4
    assert cap["estimate"] == {
        "requests_per_second": 50,
        "records_per_second": 25_000,
        "hot_key_backlog_per_second": 150,
    }


def test_new_topic_trials(cap: Any) -> None:
    # The counts differ from run to run, so only what must always hold is asserted.
    trials = cap["new_topic"]
    assert [t["waited_for_leader"] for t in trials] == [False, True] * 10
    for t in trials:
        assert t["reported_delivered"] == 9
        assert t["in_log"] == 9 - len(t["lost"])
        assert all(record in t["reported_without_offset"] for record in t["lost"])
    assert not any(t["lost"] for t in trials if t["waited_for_leader"])
