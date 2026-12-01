"""M9 metrics on a model: computed from the SaaS capture. Expected figures typed by hand."""

import json
import os
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

from sdde import metrics

ROOT = Path(__file__).resolve().parents[1]
COMPUTED = ROOT / "data" / "modeling" / "metrics" / "computed.json"
JUL, AUG, SEP = "20260731", "20260831", "20260930"


@pytest.fixture(scope="module")
def out() -> Any:
    return json.loads(Path(os.environ.get("SDDE_METRICS", COMPUTED)).read_text(encoding="utf-8"))


def test_month_totals(out: Any) -> None:
    assert out["rows_read"] == 60
    got = {m: (v["total"]["mrr"], v["total"]["paying"], v["total"]["seats"]) for m, v in
           out["months"].items()}  # fmt: skip
    assert got == {
        JUL: ("1510.33", 19, 135),
        AUG: ("1506.33", 19, 138),
        SEP: ("1506.33", 19, 138),
    }


def test_september_ratios(out: Any) -> None:
    total = out["months"][SEP]["total"]
    assert total["accounts"] == 20
    assert total["per_paying_account"] == "79.28"
    assert total["per_account"] == "75.32"
    assert total["per_seat"] == "10.92"
    assert out["months"][SEP]["average_of_plan_ratios"] == "85.70"


def test_september_by_plan(out: Any) -> None:
    got = {
        plan: (v["accounts"], v["paying"], v["mrr"], v["per_paying_account"])
        for plan, v in out["months"][SEP]["plans"].items()
    }
    assert got == {
        "annual": (1, 1, "83.33", "83.33"),
        "starter": (11, 11, "568.00", "51.64"),
        "team": (8, 7, "855.00", "122.14"),
    }


def test_plans_add_to_the_month(out: Any) -> None:
    assert len(out["months"]) == 3
    for month, value in out["months"].items():
        assert value["plans"], month
        for key in ("accounts", "paying", "seats"):
            assert sum(p[key] for p in value["plans"].values()) == value["total"][key]
        summed = sum(Decimal(p["mrr"]) for p in value["plans"].values())
        assert summed == Decimal(value["total"]["mrr"]), month


def test_plan_counts_move_between_months(out: Any) -> None:
    counts = {m: {p: v["accounts"] for p, v in out["months"][m]["plans"].items()} for m in
              (JUL, AUG)}  # fmt: skip
    assert (counts[JUL]["starter"], counts[AUG]["starter"]) == (10, 11)
    assert (counts[JUL]["team"], counts[AUG]["team"]) == (9, 8)


def test_across_time(out: Any) -> None:
    assert out["across_time"]["all"] == {"sum": "4522.99", "closing": "1506.33",
                                         "average": "1507.66"}  # fmt: skip
    assert out["across_time"]["accounts"]["1001"] == {
        "sum": "630.00",
        "closing": "225.00",
        "average": "210.00",
    }
    assert len(out["across_time"]["accounts"]) == 20


def test_practice_ratios_and_no_paying_account() -> None:
    """The sheet's September rows by region, and a group with nobody paying."""
    de = [(10, "100"), (2, "30")]
    fr = [(8, "200"), (0, "0")]
    f = metrics.figures

    def rows(pairs: list[tuple[int, str]]) -> metrics.Pairs:
        return [(seats, Decimal(mrr)) for seats, mrr in pairs]

    assert f(rows(de))["per_paying_account"] == "65.00"
    assert f(rows(fr))["per_paying_account"] == "200.00"
    assert f(rows(de + fr))["per_paying_account"] == "110.00"
    assert (f(rows(de + fr))["per_seat"], f(rows(de))["per_seat"]) == ("16.50", "10.83")
    nobody = f(rows([(0, "0")]))
    assert (nobody["per_paying_account"], nobody["paying"]) == (None, 0)


def test_estimate() -> None:
    assert metrics.estimate() == {"snapshot_rows": 3_600_000, "overstated_times": 36}
