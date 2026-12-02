"""P13 envelopes and metadata columns on Kafka 4.4 and PostgreSQL 16. Expected values typed by hand
from the fixed input of content/claims/p13.md (event, ride, cents, producer header per offset)."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import envelope as e

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p13" / "captured" / "capture.json"
PAYMENT = [
    ["e1", "r1", 450, "pay-1.4", "1", 0],
    ["e2", "r2", 300, "pay-1.4", "1", 1],
    ["e3", "r3", 900, "pay-1.5", "1", 2],
    ["e4", "r4", 500, None, "1", 5],
]
OUTCOME = [
    [0, "accepted", None],
    [1, "accepted", None],
    [2, "accepted", None],
    [3, "duplicate", None],
    [4, "held", "conflict"],
    [5, "accepted", None],
]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_the_last_header_value_wins() -> None:
    headers = [("producer", b"a"), ("event_id", b"e1"), ("producer", b"b")]
    assert e.columns(headers) == {"producer": "b", "event_id": "e1"}
    assert e.columns(None) == {}


def test_versions_are_the_real_ones(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["kafka"]["broker"] == "4.4.0"


def test_headers_leave_the_value_bytes_alone(cap: Any) -> None:
    with_h, without = cap["s1"]["with_headers"], cap["s1"]["without_headers"]
    assert [name for name, _ in with_h["headers"]] == ["event_id", "schema_version", "producer"]
    assert without["headers"] == []
    assert with_h["value_sha256"] == without["value_sha256"] and len(with_h["value_sha256"]) == 64
    assert with_h["old_reader"] == without["old_reader"] == 450


def test_a_wrapped_value_hides_the_amount(cap: Any) -> None:
    wrapped = json.loads(cap["s2"]["value"])
    assert wrapped["payload"]["amount_cents"] == 450 and wrapped["meta"]["event_id"] == "e1"
    assert cap["s2"]["old_reader"] is None


def test_six_deliveries(cap: Any) -> None:
    first = cap["s3"]["first"]
    assert [step[0] for step in first["steps"]] == [0, 1, 2, 3, 4, 5]
    assert [step[1:] for step in first["steps"]] == [row[1:] for row in OUTCOME]
    assert first["payment"] == PAYMENT
    assert first["outcome"] == OUTCOME
    assert first["total_cents"] == 2150
    assert first["rows_by_pay_1_5"] == ["e3"]
    assert first["empty_producer"] == 1
    assert first["appended"] == {"rows": 6, "total_cents": 3449}


def test_all_six_again_change_nothing(cap: Any) -> None:
    again = cap["s3"]["again"]
    assert [step[1] for step in again["steps"]] == ["redelivery"] * 6
    assert again["payment"] == PAYMENT and again["outcome"] == OUTCOME
    assert again["total_cents"] == 2150
    assert again["appended"] == {"rows": 12, "total_cents": 6898}


def test_headers_as_the_console_consumer_prints_them(cap: Any) -> None:
    lines = cap["s3"]["console"]
    assert len(lines) == 6
    assert "producer:pay-1.4" in lines[0] and "event_id:e1" in lines[0]
    assert "producer" not in lines[5] and "event_id:e4" in lines[5]


def test_a_forwarder_adds_a_second_value(cap: Any) -> None:
    s4 = cap["s4"]
    assert s4["values"] == ["pay-1.4", "forwarder-2.0"]
    assert (s4["first"], s4["last"]) == ("pay-1.4", "forwarder-2.0")
    assert s4["console"].count("producer:") == 2


def test_crash_after_the_database_commit(cap: Any) -> None:
    run = cap["s5"]["after_database_commit"]
    assert run["committed_after_crash"] is None
    assert run["read_again"] == [0, "redelivery"]
    assert run["rows_after_crash"] == run["rows_after_rerun"] == {"payment": 1, "outcome": 1}
    assert run["committed_after_rerun"] == 1


def test_crash_before_the_database_commit(cap: Any) -> None:
    run = cap["s5"]["before_database_commit"]
    assert run["committed_after_crash"] == 1
    assert run["rows_after_crash"] == {"payment": 1, "outcome": 1}
    assert run["read_again"] == [1, "accepted"]
    assert run["rows_after_rerun"] == {"payment": 2, "outcome": 2}
    assert run["committed_after_rerun"] == 2


def test_a_resend_looks_changed_only_through_ingested_at(cap: Any) -> None:
    s6 = cap["s6"]
    assert [row[0] for row in s6["e2_rows"]] == [1, 3]
    assert s6["distinct_with_ingested_at"] == 2
    assert s6["distinct_without_ingested_at"] == 1


def test_a_record_without_event_id_is_held(cap: Any) -> None:
    s7 = cap["s7"]
    assert s7["step"] == [6, "held", "no event_id"]
    assert s7["payment_rows"] == 4


def test_estimate(cap: Any) -> None:
    assert cap["estimate"] == {
        "records_per_day": 43_200_000,
        "payload_gb": 8.64,
        "header_gb": 6.48,
        "with_copies_gb": 45.36,
        "ten_times_with_copies_gb": 453.6,
    }
