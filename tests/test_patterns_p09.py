"""P09 idempotency keys: the committed Postgres capture. Expected values come from orders.csv."""

import csv
import json
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import capture_patterns  # noqa: E402

CAPTURE = ROOT / "data" / "patterns" / "p09" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(CAPTURE.read_text(encoding="utf-8"))


def stored(*order_ids: str, keyed: bool = True) -> list[dict[str, Any]]:
    """The rows each order should leave behind, from orders.csv: one point per whole dollar."""
    with (ROOT / "data/orders/generated/orders.csv").open(encoding="utf-8", newline="") as file:
        orders = {o["order_id"]: o for o in csv.DictReader(file)}
    return [
        ({"idempotency_key": f"order-points:{i}"} if keyed else {})
        | {"order_id": i, "customer_id": orders[i]["customer_id"]}
        | {"points": int(orders[i]["amount"].split(".")[0])}
        for i in order_ids
    ]


def returned(run: Any) -> list[int]:
    return [len(d["returned"]) for d in run["deliveries"]]


def test_without_a_key_the_retry_adds_a_second_row(cap: Any) -> None:
    run = cap["no_key"]
    assert returned(run) == [1, 1, 1, 1]
    assert [r["points"] for r in run["rows"]] == [251, 35, 35, 26]
    assert [{k: v for k, v in r.items() if k != "entry_id"} for r in run["rows"]] == stored(
        "ord_4801", "ord_4802", "ord_4802", "ord_4803", keyed=False
    )


def test_with_a_key_the_retry_returns_nothing_and_adds_nothing(cap: Any) -> None:
    run = cap["keyed"]
    assert returned(run) == [1, 1, 0, 1]
    assert run["rows"] == stored("ord_4801", "ord_4802", "ord_4803")
    assert [d["verdict"] for d in run["deliveries"]] == ["new", "new", "duplicate", "new"]


def test_a_plain_insert_of_a_used_key_errors(cap: Any) -> None:
    assert cap["plain_insert_error"]["sqlstate"] == "23505"
    assert "order-points:ord_4802" in cap["plain_insert_error"]["detail"]


def test_a_reused_key_with_other_points_is_a_conflict(cap: Any) -> None:
    reused = cap["reused_key"]
    assert (reused["returned"], reused["verdict"]) == ([], "conflict")
    assert (reused["sent"]["points"], reused["stored"][0]["points"]) == (70, 35)


@pytest.mark.parametrize(("name", "landed"), [("race_commit", 0), ("race_rollback", 1)])
def test_a_second_sender_waits_for_the_first(cap: Any, name: str, landed: int) -> None:
    race = cap[name]
    assert race["second_blocked"] is True
    assert race["waiting"][0]["wait_event_type"] == "Lock"
    assert len(race["first_returned"]) == 1
    assert len(race["second_returned"]) == landed
    # Both branches start from the same three rows, race for the same key and end the same.
    assert race["sent"]["key"] == "order-points:ord_4804"
    assert race["waiting"][0]["wait_event"] == "transactionid"
    assert race["rows"] == stored("ord_4801", "ord_4802", "ord_4803", "ord_4804")


class FakeConnection:
    def __enter__(self) -> "FakeConnection":
        return self

    def __exit__(self, *exc: object) -> None:
        pass

    def commit(self) -> None:
        pass

    def rollback(self) -> None:
        pass


@pytest.mark.parametrize(
    ("sender_b", "error"),
    [(ValueError("sender B failed"), "sender B failed"), (None, "never waited")],
)
def test_the_race_fails_loudly(
    monkeypatch: pytest.MonkeyPatch, sender_b: Exception | None, error: str
) -> None:
    senders: list[FakeConnection] = []

    def connect(*args: object, **kwargs: object) -> FakeConnection:
        senders.append(FakeConnection())
        return senders[-1]

    def run(conn: FakeConnection, name: str, params: object = None) -> list[Any]:
        if conn is senders[1] and sender_b:
            raise sender_b
        return []  # no lock wait is ever seen

    monkeypatch.setattr(capture_patterns.psycopg, "connect", connect)
    monkeypatch.setattr(capture_patterns, "run", run)
    with pytest.raises((ValueError, RuntimeError), match=error):
        capture_patterns.race("commit", {"key": "k"})


def test_a_key_made_per_attempt_stops_nothing(cap: Any) -> None:
    assert [len(d["returned"]) for d in cap["per_attempt_key"]] == [1, 1]


def test_the_capture_matches_the_committed_sql(cap: Any) -> None:
    files = {
        p.name: p.read_text(encoding="utf-8") for p in (ROOT / "sql/patterns/p09").glob("*.sql")
    }
    assert cap["sql"] == files
    assert cap["server_version"].startswith("19")


def test_an_unknown_id_never_reaches_docker(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[Any] = []
    monkeypatch.setattr(sys, "argv", ["capture_patterns.py", "p99"])

    def run(*args: object, **kwargs: object) -> None:
        calls.append(args)

    def connect(*args: object, **kwargs: object) -> None:
        pytest.fail("db")

    monkeypatch.setattr(capture_patterns.subprocess, "run", run)
    monkeypatch.setattr(capture_patterns.psycopg, "connect", connect)
    assert capture_patterns.main() == 2
    assert calls == []
