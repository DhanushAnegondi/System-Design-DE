"""The reconciliation SQL files on hand-made rows, and the script's own guards."""

import sys
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "source-target-reconciliation"

import reconcile_orders  # noqa: E402

from sdde.capture import spark  # noqa: E402
from sdde.capture.readable import CSV_TYPES  # noqa: E402

pytestmark = pytest.mark.docker

DQ4 = ["ord_4830", "ord_4851", "ord_4872", "ord_4893", "ord_4914", "ord_4935"]
SOURCE = "('a','paid',10), ('b','paid',20), ('c','paid',30)"
TARGET = "('a','paid',10), ('a','paid',10), ('c','paid',30), ('d','placed',5)"


def sql(name: str) -> str:
    return (SQL / name).read_text("utf-8")


def sides(source: str, target: str) -> spark.Job:
    """Both comparison files on hand-made (order_id, status, amount) rows."""
    tables = {}
    for view, values in (("source", source), ("target", target)):
        rows = (
            "select col1 as order_id, col2 as status, cast(col3 as decimal(10,2)) as amount"
            f" from values {values or '(null, null, null)'}"
        )
        tables[view] = {"sql": rows if values else rows + " where false"}
    names = ("010_counts_and_sums.sql", "020_key_diff.sql")
    return {"tables": tables, "queries": {name: sql(name) for name in names}}


def eligible(source_snapshot: spark.Job, query: str) -> spark.Job:
    setup = [sql("030_eligible_source.sql")]
    return {"tables": {"source_snapshot": source_snapshot}, "setup": setup, "queries": {"q": query}}


HAND = {
    # By hand: only "out" is cancelled, placed on 2026-11-23 and cancelled within one hour.
    "sql": "select col1 as order_id, col2 as status, cast(col3 as timestamp) as placed_at,"
    " cast(col4 as timestamp) as updated_at from values"
    " ('out','cancelled','2026-11-23 09:00:00+00','2026-11-23 10:00:00+00'),"
    " ('late','cancelled','2026-11-23 09:00:00+00','2026-11-23 10:00:01+00'),"
    " ('paid','paid','2026-11-23 09:00:00+00','2026-11-23 09:30:00+00'),"
    " ('day2','cancelled','2026-11-24 09:00:00+00','2026-11-24 09:30:00+00')"
}


@pytest.fixture(scope="module")
def ran() -> list[dict[str, spark.Result]]:
    """Every case of this module in one Spark session."""
    csv = ROOT / "data/orders/captured/source/after_load_0003.csv"
    capture = {"csv": csv, "columns": CSV_TYPES}
    dropped = "select order_id from source_snapshot except select order_id from source order by 1"
    jobs = [
        sides(SOURCE, TARGET),
        sides("", ""),
        eligible(HAND, "select order_id from source order by 1"),
        eligible(capture, dropped),
    ]
    return spark.run(jobs)[1]


def rows(result: spark.Result) -> list[tuple[object, ...]]:
    return [tuple(row) for row in result["rows"]]


def test_the_sql_files_on_a_missing_an_extra_and_a_duplicate_key(
    ran: list[dict[str, spark.Result]],
) -> None:
    assert rows(ran[0]["010_counts_and_sums.sql"]) == [
        ("source", 3, 3, "60.00"),
        ("target", 4, 3, "55.00"),
    ]
    assert rows(ran[0]["020_key_diff.sql"]) == [
        ("missing_in_target", "b", "paid", "20.00"),
        ("unexpected_in_target", "d", "placed", "5.00"),
    ]


def test_two_empty_sides_match_so_the_sql_alone_cannot_fail_them(
    ran: list[dict[str, spark.Result]],
) -> None:
    assert rows(ran[1]["010_counts_and_sums.sql"]) == [
        ("source", 0, 0, "0.00"),
        ("target", 0, 0, "0.00"),
    ]
    assert rows(ran[1]["020_key_diff.sql"]) == []


def test_the_eligible_source_drops_only_day_one_cancellations_within_an_hour(
    ran: list[dict[str, spark.Result]],
) -> None:
    assert rows(ran[2]["q"]) == [("day2",), ("late",), ("paid",)]


def test_the_eligible_source_of_the_capture_leaves_out_the_six_planted_orders(
    ran: list[dict[str, spark.Result]],
) -> None:
    assert [r[0] for r in rows(ran[3]["q"])] == DQ4


def test_the_failing_rows_of_the_row_diff_are_kept() -> None:
    found = {(m["load"], m["step"]): m for m in reconcile_orders.build()["moments"]}
    backfill = found["idempotent", "backfill-commit"]["row_diff_rows"]
    assert [r["order_id"] for r in backfill] == DQ4
    # 180 target rows against 160: twenty copies too many.
    naive = found["naive", "load-0003-run2"]["row_diff_rows"]
    assert [r["side"] for r in naive] == ["extra_in_target"] * 20


def test_a_disagreement_stops_the_script_even_without_assertions(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    right = reconcile_orders.reconcile

    def wrong(
        source: list[tuple[str, Decimal]], target: list[tuple[str, Decimal]]
    ) -> dict[str, Any]:
        found = right(source, target)
        return {**found, "source": {**found["source"], "rows": 0}}

    monkeypatch.setattr(reconcile_orders, "reconcile", wrong)
    with pytest.raises(SystemExit, match="disagree"):
        reconcile_orders.build()
