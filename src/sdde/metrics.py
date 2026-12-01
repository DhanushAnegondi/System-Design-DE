"""M9 metrics on a model: figures computed from the captured SaaS month-end rows. No engine."""

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

Pairs = list[tuple[int, Decimal]]  # (active seats, MRR) per account at one month end


def money(value: Decimal) -> str:
    return str(value.quantize(Decimal("0.01"), ROUND_HALF_UP))  # ties away from zero, as M3


def ratio(top: Decimal, bottom: int) -> str | None:
    return money(top / bottom) if bottom else None


def figures(rows: Pairs) -> dict[str, Any]:
    """Every metric of one group; ratios are taken after adding up."""
    mrr = sum((m for _, m in rows), Decimal(0))
    seats = sum(s for s, _ in rows)
    paying = sum(m > 0 for _, m in rows)
    return {
        "accounts": len(rows),
        "paying": paying,
        "seats": seats,
        "mrr": money(mrr),
        "per_paying_account": ratio(mrr, paying),
        "per_account": ratio(mrr, len(rows)),
        "per_seat": ratio(mrr, seats),
    }


def across(monthly: list[Decimal]) -> dict[str, str]:
    """Three rules over month ends, oldest first."""
    total = sum(monthly, Decimal(0))
    return {
        "sum": money(total),
        "closing": money(monthly[-1]),
        "average": money(total / len(monthly)),
    }


def compute(capture: dict[str, Any], mutate: bool = False) -> dict[str, Any]:
    """`mutate` swaps the ratio of totals for the plain average of the plan ratios."""
    query = capture["queries"]["mrr"]
    rows = [dict(zip(query["columns"], row, strict=True)) for row in query["rows"]]
    if not rows:
        raise ValueError("no MRR rows in the capture")
    for row in rows:
        row["mrr"] = Decimal(row["mrr_eur"])
    ends = sorted({row["month_end_key"] for row in rows})

    def group(chosen: list[dict[str, Any]]) -> Pairs:
        return [(row["active_seats"], row["mrr"]) for row in chosen]

    months: dict[str, Any] = {}
    for end in ends:
        month = [row for row in rows if row["month_end_key"] == end]
        plans = {
            plan: figures(group([r for r in month if r["plan_code"] == plan]))
            for plan in sorted({r["plan_code"] for r in month})
        }
        ratios = [Decimal(p["per_paying_account"]) for p in plans.values() if p["paying"]]
        wrong = money(sum(ratios, Decimal(0)) / len(ratios))
        total = figures(group(month))
        if mutate:
            total["per_paying_account"] = wrong
        months[str(end)] = {"total": total, "plans": plans, "average_of_plan_ratios": wrong}

    def over_time(chosen: list[dict[str, Any]]) -> dict[str, str]:
        return across(
            [sum((r["mrr"] for r in chosen if r["month_end_key"] == e), Decimal(0)) for e in ends]
        )

    accounts = sorted({row["app_id"] for row in rows})
    return {
        "rows_read": len(rows),
        "months": months,
        "across_time": {
            "all": over_time(rows),
            "accounts": {a: over_time([r for r in rows if r["app_id"] == a]) for a in accounts},
        },
        "estimate": estimate(),
    }


def estimate() -> dict[str, int]:
    """Assumed: 100,000 accounts, 36 month ends, flat MRR."""
    return {"snapshot_rows": 100_000 * 36, "overstated_times": 36}
