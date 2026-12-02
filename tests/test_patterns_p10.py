"""P10 transactional writes, PostgreSQL 16 and Kafka 4.4. Expected values typed by hand."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import txwrites

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p10" / "captured" / "capture.json"
NOTHING = {"charges": 0, "night_total": 0, "bill_run": 0}


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_row_by_row_leaves_half(cap: Any) -> None:
    assert cap["s1"] == {"sqlstate": "23514", "charges": 2}


def test_one_transaction_leaves_nothing(cap: Any) -> None:
    assert cap["s2"] == {
        "seen_before_error": NOTHING,
        "sqlstate": "23514",
        "next_statement": "25P02",  # in_failed_sql_transaction
        "after_rollback": NOTHING,
    }
    assert cap["s3"] == {"after_close": NOTHING}


def test_all_or_nothing_is_not_once(cap: Any) -> None:
    assert cap["s4"] == {"charges": 6}
    assert cap["s5"] == {
        "first": "billed",
        "again": "already billed",
        "changed": "refused",
        "charges": 3,
        "total": [[700, 3]],
    }
    assert cap["s6"] == {
        "waiting": ["Lock", "transactionid"],
        "first": "billed",
        "second": "already billed",
        "charges": 3,
    }


def test_two_reads(cap: Any) -> None:
    assert cap["s7"]["read_committed"] == {"charges": [], "total": [[700, 3]]}
    assert cap["s7"]["repeatable_read"] == {"charges": [], "total": []}


def test_offsets_and_markers(cap: Any) -> None:
    log = cap["kafka"]["k1"]
    assert log["read_committed"] == [[0, "a1"], [1, "a2"], [6, "p1"]]
    assert log["read_uncommitted"] == [[0, "a1"], [1, "a2"], [3, "b1"], [4, "b2"], [6, "p1"]]


def test_two_topics_together(cap: Any) -> None:
    k2 = cap["kafka"]["k2"]
    assert k2["read_committed"] == {"receipts": ["r1"], "totals": ["r1"]}
    assert k2["read_uncommitted"] == {"receipts": ["r1", "r2"], "totals": ["r1", "r2"]}


def test_open_transaction_holds_readers(cap: Any) -> None:
    assert cap["kafka"]["k3"] == {
        "while_open": {"read_committed": [], "read_uncommitted": ["x1", "x2"]},
        "after_commit": {"read_committed": ["x1", "x2"]},
    }


def test_read_position_in_the_transaction(cap: Any) -> None:
    k4 = cap["kafka"]["k4"]
    assert k4["first"] == {"input": ["r1", 0], "committed": 1}
    assert k4["aborted"] == {"input": ["r2", 1], "committed": 1, "position": 2}
    assert k4["after_seek"] == {"input": ["r2", 1]}
    assert k4["retried"] == {"committed": 2}
    assert k4["outputs"] == {
        "read_committed": ["r1", "r2"],
        "read_uncommitted": ["r1", "r2", "r2"],
    }
    assert k4["restarted_consumer"] == []


def test_second_producer_fences_the_first(cap: Any) -> None:
    k5 = cap["kafka"]["k5"]
    assert k5["error"] in ("_FENCED", "PRODUCER_FENCED", "INVALID_PRODUCER_EPOCH")
    assert k5["read_committed"] == []
    assert k5["read_uncommitted"] == ["f1"]


def test_estimate() -> None:
    assert txwrites.estimate() == {"open_seconds": 50}
