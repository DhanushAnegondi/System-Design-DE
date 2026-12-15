"""Reconcile the captured orders tables against the captured source snapshots with Apache Spark.

Reads data/orders/captured (the run behind the question page), runs
sql/source-target-reconciliation over it, repeats the checks in plain Python, and writes
data/source-target-reconciliation/derived/reconciliation.json. Needs Docker.
"""

import json
from collections.abc import Iterable
from decimal import Decimal
from pathlib import Path
from typing import Any

from sdde.capture import spark
from sdde.capture.readable import CSV_TYPES, TARGET_TYPES

ROOT = Path(__file__).resolve().parents[1]
CAPTURED = ROOT / "data" / "orders" / "captured"
SQL = ROOT / "sql" / "source-target-reconciliation"
OUT = ROOT / "data" / "source-target-reconciliation" / "derived" / "reconciliation.json"

# (load, step of the question page's trace, capture folder, source snapshot taken after that load)
MOMENTS = [
    ("idempotent", "load-0001", "step_02_load_0001", "after_load_0001"),
    ("idempotent", "load-0002", "step_03_load_0002", "after_load_0002"),
    ("idempotent", "load-0003-run1-commit", "step_04_load_0003_run1", "after_load_0003"),
    ("idempotent", "load-0003-run2", "step_05_load_0003_run2", "after_load_0003"),
    ("idempotent", "backfill-commit", "step_08_backfill", "after_load_0003"),
    ("naive", "load-0003-run2", "step_05_load_0003_run2", "after_load_0003"),
]


# [python-check]
def reconcile(
    source: list[tuple[str, Decimal]], target: list[tuple[str, Decimal]]
) -> dict[str, Any]:
    """Counts, sums and key diffs of two lists of (order_id, amount) rows."""

    def totals(rows: list[tuple[str, Decimal]]) -> dict[str, Any]:
        return {
            "rows": len(rows),
            "orders": len({order_id for order_id, _ in rows}),
            "amount": str(sum((amount for _, amount in rows), Decimal("0.00"))),
        }

    source_keys = {order_id for order_id, _ in source}
    target_keys = {order_id for order_id, _ in target}
    return {
        "source": totals(source),
        "target": totals(target),
        "missing": sorted(source_keys - target_keys),
        "unexpected": sorted(target_keys - source_keys),
    }


# [/python-check]


def _json(path: Path) -> Any:
    return json.loads(path.read_text("utf-8"))


def _live_files(folder: Path) -> list[str]:
    """The data files of the snapshot that was current when the step was captured."""
    current = _json(folder / "metadata.json")["current-snapshot-id"]
    return [str(CAPTURED / f["path"]) for f in _json(folder / "files.json")[str(current)]]


def _agree(same: bool, *what: object) -> None:
    """Not assert, which python -O removes."""
    if not same:
        raise SystemExit(f"disagreement: {what}")


def _job(folder: str, load: str, snapshot: str) -> spark.Job:
    csv = CAPTURED / "source" / f"{snapshot}.csv"
    files = _live_files(CAPTURED / "iceberg" / load / folder)
    names = ("010_counts_and_sums.sql", "020_key_diff.sql")
    queries = {name: (SQL / name).read_text("utf-8") for name in names}
    queries |= {side: f"select order_id, amount from {side}" for side in ("source", "target")}
    tables: dict[str, Any] = {
        "source": {"csv": csv, "columns": CSV_TYPES},
        "target_files": {"parquet": files, "columns": TARGET_TYPES},
    }
    # The target is the rows that count: the backfill keeps excluded orders as rows, marked.
    setup = ["create or replace temporary view target as select * from target_files where counted"]
    return {"tables": tables, "setup": setup, "queries": queries}


def _moment(
    load: str, step: str, folder: str, snapshot: str, results: dict[str, spark.Result]
) -> dict[str, Any]:
    captured = CAPTURED / "iceberg" / load / folder
    totals = {r["side"]: r for r in spark.records(results["010_counts_and_sums.sql"])}
    keys = spark.records(results["020_key_diff.sql"])
    source_rows, target_rows = (
        [(order_id, Decimal(amount)) for order_id, amount in results[side]["rows"]]
        for side in ("source", "target")
    )
    found = reconcile(source_rows, target_rows)

    # SQL, Python and the capture's own 010_totals must agree, or the page would show a guess.
    for side in ("source", "target"):
        row = totals[side]
        in_sql = {"rows": row["row_count"], "orders": row["order_count"], "amount": row["amount"]}
        _agree(in_sql == found[side], load, step, side, in_sql, found[side])
    verify = _json(captured / "verify.json")
    was = verify["010_totals"][0]
    captured_totals = (was["row_count"], was["amount"])
    sql_totals = (found["target"]["rows"], found["target"]["amount"])
    _agree(captured_totals == sql_totals, load, step, "verify.json", captured_totals, sql_totals)

    def side_of(name: str) -> list[dict[str, Any]]:
        return [{k: v for k, v in r.items() if k != "side"} for r in keys if r["side"] == name]

    missing, unexpected = side_of("missing_in_target"), side_of("unexpected_in_target")
    for name, rows in (("missing", missing), ("unexpected", unexpected)):
        _agree([r["order_id"] for r in rows] == found[name], load, step, name, rows, found[name])
    return {
        "load": load,
        "step": step,
        "source_snapshot": f"data/orders/captured/source/{snapshot}.csv",
        "source": found["source"],
        "target": found["target"],
        "missing": missing,
        "unexpected": unexpected,
        # Whole-row differences, as captured by sql/verify/030_diff_source.sql.
        "row_diff": len(verify["030_diff_source"]),
        "row_diff_rows": verify["030_diff_source"],
    }


def build(moments: Iterable[tuple[str, str, str, str]] = MOMENTS) -> dict[str, Any]:
    moments = list(moments)
    jobs = [_job(folder, load, snapshot) for load, _, folder, snapshot in moments]
    spark_version, results = spark.run(jobs)
    return {
        "script": "scripts/reconcile_orders.py",
        "command": "uv run python scripts/reconcile_orders.py",
        "spark": spark_version,
        "moments": [_moment(*m, r) for m, r in zip(moments, results, strict=True)],
    }


if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(build(), indent=2) + "\n", encoding="utf-8", newline="\n")
    for m in _json(OUT)["moments"]:
        lost, extra = len(m["missing"]), len(m["unexpected"])
        print(m["load"], m["step"], m["source"], m["target"], lost, extra, m["row_diff"])
