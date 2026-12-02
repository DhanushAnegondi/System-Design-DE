"""Invariants of the committed CDC run (make capture-cdc). CDC_CAPTURE=<dir>: another run."""

import csv
import itertools
import json
import os
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from sdde.capture import cdc

ROOT = Path(__file__).parents[2]
FOLDER = Path(os.environ.get("CDC_CAPTURE") or ROOT / "data" / "cdc-wal-debezium" / "captured")
A, B, C = "ord_4821", "ord_4822", "ord_4823"
STEPS = ["snapshot", "update", "delete", "stop", "crash", "redeliver"]
# Worked out by hand from the order ids and what each step writes.
SINK = {
    "snapshot": {A: "placed", B: "placed", C: "placed"},
    "update": {A: "paid", B: "placed", C: "placed"},
    "delete": {A: "paid", C: "placed"},
    "stop": {A: "paid", C: "placed"},
    "crash": {A: "refunded", C: "paid"},
    "redeliver": {A: "refunded", C: "paid"},
}
CHANGES = {
    "snapshot": [("r", A, "placed"), ("r", B, "placed"), ("r", C, "placed")],
    "update": [("u", A, "paid")],
    "delete": [("d", B, "placed"), ("null", B, None)],
    "stop": [],
    "crash": [("u", A, "refunded"), ("u", C, "paid")],
    "redeliver": [("u", A, "refunded"), ("u", C, "paid")],
}


@pytest.fixture(scope="module")
def run() -> dict[str, Any]:
    return json.loads((FOLDER / "cdc.json").read_text("utf-8"))


def step(run: dict[str, Any], name: str) -> dict[str, Any]:
    return next(s for s in run["steps"] if s["id"] == name)


def lsn(text: str) -> int:
    high, low = text.split("/")
    return (int(high, 16) << 32) + int(low, 16)


def key(record: dict[str, Any]) -> str:
    return record["id"] if record["op"] == "null" else record["row"]["id"]


def test_the_orders_are_the_generated_ones(run: dict[str, Any]) -> None:
    with (ROOT / "data/orders/generated/orders.csv").open(encoding="utf-8", newline="") as f:
        source = {r["order_id"]: r for r in csv.DictReader(f)}
    assert [(r["id"], r["customer"], r["amount"], r["currency"]) for r in run["initial"]] == [
        (k, source[k]["customer_id"], source[k]["amount"], source[k]["currency"]) for k in (A, B, C)
    ]
    assert [r["status"] for r in run["initial"]] == ["placed"] * 3


def test_each_step_publishes_its_own_changes_at_dense_offsets(run: dict[str, Any]) -> None:
    assert [s["id"] for s in run["steps"]] == STEPS
    records = [r for s in run["steps"] for r in s["records"]]
    assert [r["offset"] for r in records] == list(range(len(records)))
    for s in run["steps"]:
        got = [(r["op"], key(r), r.get("row", {}).get("status")) for r in s["records"]]
        assert got == CHANGES[s["id"]], s["id"]


def test_the_delete_is_followed_by_a_tombstone_with_its_key(run: dict[str, Any]) -> None:
    delete, tombstone = step(run, "delete")["records"]
    assert tombstone["offset"] == delete["offset"] + 1
    assert key(delete) == tombstone["id"] == B
    assert "row" not in tombstone


def test_lsns_are_real_positions_that_only_move_forward(run: dict[str, Any]) -> None:
    snapshot = {lsn(r["lsn"]) for r in step(run, "snapshot")["records"]}
    assert len(snapshot) == 1
    order = [*snapshot]
    order += [
        lsn(r["lsn"])
        for n in ("update", "delete", "crash")
        for r in step(run, n)["records"]
        if "lsn" in r
    ]
    assert order == sorted(set(order))
    # The page says the slot had not yet confirmed the delete when the run read it.
    delete = step(run, "delete")
    assert lsn(delete["slot"]["confirmed_flush_lsn"]) < lsn(delete["records"][0]["lsn"])


def test_a_stopped_connector_leaves_the_slot_still_while_retained_wal_grows(
    run: dict[str, Any],
) -> None:
    stop = step(run, "stop")
    before, after = stop["slot_before_writes"], stop["slot"]
    assert stop["connector_state"] == "STOPPED"
    assert after["active"] is False
    assert after["restart_lsn"] == before["restart_lsn"]
    assert after["confirmed_flush_lsn"] == before["confirmed_flush_lsn"]
    assert after["retained_bytes"] > before["retained_bytes"]
    for slot in (before, after):
        assert slot["retained_bytes"] == lsn(slot["current_lsn"]) - lsn(slot["restart_lsn"])
        assert slot["behind_bytes"] == lsn(slot["current_lsn"]) - lsn(slot["confirmed_flush_lsn"])
    backlog = [lsn(r["lsn"]) for r in step(run, "crash")["records"]]
    assert lsn(after["confirmed_flush_lsn"]) < backlog[0] < backlog[-1] <= lsn(after["current_lsn"])


def test_a_kill_before_the_offset_is_saved_redelivers_exactly_the_backlog(
    run: dict[str, Any],
) -> None:
    crash, again = step(run, "crash"), step(run, "redeliver")
    first, second = crash["records"], again["records"]
    assert [(r["lsn"], r["row"]) for r in second] == [(r["lsn"], r["row"]) for r in first]
    assert second[0]["offset"] == first[-1]["offset"] + 1
    # The slot had not moved past the first change when the connector was killed.
    assert lsn(crash["slot"]["confirmed_flush_lsn"]) < lsn(first[0]["lsn"])
    # A graceful stop afterwards saved the offset, and only then did the slot move.
    assert lsn(again["slot"]["confirmed_flush_lsn"]) >= lsn(second[-1]["lsn"])


def test_the_keyed_sink_matches_the_source_wherever_the_connector_is_running(
    run: dict[str, Any],
) -> None:
    for s in run["steps"]:
        assert {r["id"]: r["status"] for r in s["sink"]} == SINK[s["id"]], s["id"]
        assert len(s["sink"]) == len(SINK[s["id"]])
        if s["id"] != "stop":
            assert s["sink"] == s["source"], s["id"]
    assert step(run, "stop")["sink"] != step(run, "stop")["source"]


def test_the_trace_names_the_run_it_describes(run: dict[str, Any]) -> None:
    trace = json.loads((FOLDER / "traces" / "cdc-orders.json").read_text("utf-8"))
    assert [s["id"] for s in trace["steps"]] == STEPS
    assert trace["captured"] == run["captured"]
    assert trace["engine"] == run["engine"]


def test_versions_command_and_pinned_images_are_recorded_without_machine_paths(
    run: dict[str, Any],
) -> None:
    versions = {e["name"]: e["version"] for e in run["engine"]}
    assert versions["debezium"].startswith("3.7.0")
    assert versions["apache/kafka"] == "4.4.0"
    assert versions["postgres"].startswith("19")
    assert run["captured"]["command"] == "make capture-cdc"
    compose = (ROOT / "docker-compose.yml").read_text("utf-8")
    assert len(run["images"]) == 3
    for image in run["images"]:
        assert "@sha256:" in image and image in compose
    for path in FOLDER.rglob("*.json"):
        assert not re.search(r"[A-Za-z]:[\\/]|/home/|/Users/", path.read_text("utf-8")), path.name


class FakeSource(cdc.Source):
    """No database: the slot has confirmed whatever `readings` says next."""

    def __init__(self, readings: Callable[[], str] = lambda: "0/20") -> None:
        self.readings = readings

    def run(self, name: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        return []

    def slot(self) -> dict[str, Any]:
        return {"confirmed_flush_lsn": self.readings(), "active": False}


def change(at: str, order: str) -> dict[str, Any]:
    row = {"id": order, "customer": "c", "amount": "1", "currency": "EUR", "status": "paid"}
    return {"offset": 0, "op": "u", "lsn": at, "row": row}


def nothing(*args: object, **kwargs: object) -> str:
    return ""


def fake_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    clock = itertools.count(0, 7)
    monkeypatch.setattr(cdc.time, "monotonic", clock.__next__)
    monkeypatch.setattr(cdc.time, "sleep", nothing)


def scripted(
    monkeypatch: pytest.MonkeyPatch, redelivered: list[dict[str, Any]], final: str
) -> dict[str, Any]:
    """scenario() over fakes. The delete stays ahead of the slot, as in the committed run."""
    backlog = [change("0/50", A), change("0/60", C)]
    reads = [[change("0/10", A)], [change("0/18", A)], [change("0/30", B)], backlog, redelivered]

    class Topic:
        def __init__(self) -> None:
            self.consumer = self

        def read(self, expected: int, quiet: float = 8) -> list[dict[str, Any]]:
            return reads.pop(0)

        def close(self) -> None:
            pass

    monkeypatch.setattr(cdc, "Topic", Topic)
    for name in ("kafka_topics", "rest", "await_state", "compose"):
        monkeypatch.setattr(cdc, name, nothing)
    fake_clock(monkeypatch)
    # Confirms 0/20 until the last record has been read, then what the graceful stop saved.
    return cdc.scenario(FakeSource(lambda: "0/20" if reads else final))


def test_a_slot_that_never_gets_there_is_an_error(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_clock(monkeypatch)
    with pytest.raises(cdc.CaptureError, match="replication slot"):
        FakeSource().await_slot(lambda _: False)


def test_a_full_redelivery_and_a_saved_offset_are_recorded(monkeypatch: pytest.MonkeyPatch) -> None:
    again = [change("0/50", A), change("0/60", C)]
    got = scripted(monkeypatch, again, final="0/60")
    assert step(got, "delete")["slot"]["confirmed_flush_lsn"] == "0/20"  # sampled behind it
    assert step(got, "redeliver")["records"] == again


@pytest.mark.parametrize(
    ("redelivered", "final", "message"),
    [
        ([change("0/50", A)], "0/60", "delivered again"),
        ([change("0/50", A), change("0/70", C)], "0/70", "delivered again"),
        ([change("0/50", A), change("0/60", C)], "0/20", "replication slot"),
    ],
)
def test_a_run_that_did_not_show_the_replay_is_not_captured(
    monkeypatch: pytest.MonkeyPatch, redelivered: list[dict[str, Any]], final: str, message: str
) -> None:
    with pytest.raises(cdc.CaptureError, match=message):
        scripted(monkeypatch, redelivered, final)
