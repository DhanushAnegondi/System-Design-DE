"""Reconciliation checks of the source-target-reconciliation page.

Expected values are by hand, from data/orders/DEFECTS.md: the backfill leaves out the six DQ-4
orders, and each run of load_0003 adds its 9 rows to the naive table.
"""

import json
import sys
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from reconcile_orders import build, reconcile  # noqa: E402

DQ4 = ["ord_4830", "ord_4851", "ord_4872", "ord_4893", "ord_4914", "ord_4935"]


def rows(*pairs: tuple[str, str]) -> list[tuple[str, Decimal]]:
    return [(order_id, Decimal(amount)) for order_id, amount in pairs]


def test_a_lost_row_hidden_by_a_duplicate_passes_the_count_and_fails_the_key_diff() -> None:
    found = reconcile(rows(("a", "10.00"), ("b", "20.00")), rows(("a", "10.00"), ("a", "10.00")))
    assert found["source"] == {"rows": 2, "orders": 2, "amount": "30.00"}
    assert found["target"] == {"rows": 2, "orders": 1, "amount": "20.00"}
    assert found["missing"] == ["b"]
    assert found["unexpected"] == []


def test_equal_sides_report_nothing() -> None:
    same = rows(("a", "0.10"), ("b", "0.20"))
    found = reconcile(same, same[::-1])
    assert found["source"] == found["target"] == {"rows": 2, "orders": 2, "amount": "0.30"}
    assert found["missing"] == found["unexpected"] == []


def moments() -> dict[tuple[str, str], dict[str, Any]]:
    return {(m["load"], m["step"]): m for m in build()["moments"]}


@pytest.mark.docker
def test_the_backfill_loses_the_six_planted_orders() -> None:
    m = moments()["idempotent", "backfill-commit"]
    assert (m["source"]["rows"], m["target"]["rows"]) == (160, 154)
    assert [r["order_id"] for r in m["missing"]] == DQ4
    assert m["unexpected"] == []
    lost = Decimal(m["source"]["amount"]) - Decimal(m["target"]["amount"])
    assert lost == sum(Decimal(r["amount"]) for r in m["missing"])
    assert m["row_diff"] == 6


@pytest.mark.docker
def test_the_naive_rerun_keeps_every_key_and_still_does_not_reconcile() -> None:
    m = moments()["naive", "load-0003-run2"]
    assert (m["source"]["rows"], m["target"]["rows"]) == (160, 180)
    assert m["source"]["orders"] == m["target"]["orders"] == 160
    assert m["missing"] == m["unexpected"] == []
    assert Decimal(m["target"]["amount"]) > Decimal(m["source"]["amount"])


@pytest.mark.docker
def test_the_idempotent_rerun_matches_on_every_check() -> None:
    m = moments()["idempotent", "load-0003-run2"]
    assert m["source"] == m["target"]
    assert m["missing"] == m["unexpected"] == []
    assert m["row_diff"] == 0


@pytest.mark.docker
def test_the_committed_results_are_what_the_script_builds() -> None:
    committed = ROOT / "data" / "source-target-reconciliation" / "derived" / "reconciliation.json"
    assert json.loads(committed.read_text("utf-8")) == build()
