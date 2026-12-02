"""H4 SQL execution and performance: real plans from PostgreSQL 16.

Run as `uv run python scripts/capture_patterns.py h4`. Needs Docker; removes its container.
Writes data/h4/captured/capture.json from sql/h4/. `--mutate` skips the ANALYZE after the new day
and writes results/batch21/mutant-h4.json. Cases follow content/claims/h4.md.
"""

import hashlib
import json
from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "h4"
OUT = pg.ROOT / "data" / "h4" / "captured" / "capture.json"
MUTANT = pg.ROOT / "results" / "batch21" / "mutant-h4.json"


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    step = pg.steps(SQL / "cases.sql")

    def do(*names: str) -> list[list[Any]]:
        rows: list[list[Any]] = []
        for name in names:
            rows = pg.query(conn, step[name])
        return rows

    def plan(sql: str) -> dict[str, Any]:
        """The statement's plan as printed, then as JSON (a write therefore runs twice)."""
        printed = pg.query(conn, f"{step['explain']}\n{sql}")
        tree = pg.query(conn, f"{step['explain_json']}\n{sql}")[0][0][0]["Plan"]
        return {
            "sql": f"{step['explain']}\n{sql}",
            "plan_text": "\n".join(r[0] for r in printed),
            "plan_json": tree,
        }

    def read(name: str) -> dict[str, Any]:
        """A query's plan and what it returns: row count, first rows and a digest of all rows."""
        rows = do(name)
        digest = hashlib.sha256(json.dumps(sorted(rows)).encode()).hexdigest()
        return plan(step[name]) | {
            "row_count": len(rows),
            "first_rows": rows[:5],
            "rows_sha256": digest,
        }

    pg.script(conn, SQL / "setup.sql")
    do("no_parallel", "no_jit", "analyze")
    counted = pg.run(conn, step["setup_counts"])
    setup = dict(zip(counted["columns"], counted["rows"][0], strict=True))

    k1 = {
        f"station_{s}": plan(step[f"k1_station_{s}"]) | {"result": do(f"k1_station_{s}")}
        for s in (1, 7)
    } | {"most_common": do("k1_most_common")}

    k2: dict[str, Any] = {"default": read("k2_join"), "forced": None}
    if not looped(k2["default"]["plan_json"]):
        do("no_hashjoin", "no_mergejoin")
        k2["forced"] = read("k2_join")
        do("reset_hashjoin", "reset_mergejoin")

    do("k7_prepare")
    k7: dict[str, Any] = {}
    for mode in ("generic", "custom"):
        do(f"k7_{mode}")
        k7[mode] = {s: plan(step[f"k7_run_{s}"]) for s in ("1", "7")}
    do("k7_reset")

    before = {case: read(f"k6_{case}") for case in ("c7", "c1")}
    do("k6_statistics", "k6_analyze")
    k6 = {case: {"before": before[case], "after": read(f"k6_{case}")} for case in before}

    do("load_rides", "load_payments")
    k3 = read("k3_new_day")
    if not mutate:
        do("analyze")
    k4 = read("k3_new_day")

    k5: dict[str, Any] = {}
    for query in ("sort", "join"):
        k5[query] = {}
        for size, setting in (("64kB", "k5_small"), ("64MB", "k5_large")):
            do(setting)
            run = read(f"k5_{query}")
            run["forced"] = False
            if query == "join" and not any(
                n["Node Type"] == "Hash Join" for n in walk(run["plan_json"])
            ):
                do("no_mergejoin", "no_nestloop")
                run = read(f"k5_{query}") | {"forced": True}
                do("reset_mergejoin", "reset_nestloop")
            k5[query][size] = run
    do("k5_reset")

    total = do("k8_sum")[0][0]
    do("k8_begin")
    updated = plan(step["k8_update"])
    do("k8_rollback")
    rolled_back = {"before": total, "after": do("k8_sum")[0][0]}
    do("k8_make_copy")
    copy_before = do("k8_copy_sum")[0][0]
    printed = pg.query(conn, f"{step['explain']}\n{step['k8_copy_update']}")  # once, no ROLLBACK
    k8 = {
        "update_plan_text": updated["plan_text"],
        "rolled_back": rolled_back,
        "copy": {"before": copy_before, "after": do("k8_copy_sum")[0][0]},
        "copy_plan_text": "\n".join(r[0] for r in printed),
    }
    return {
        "setup": setup,
        "k1": k1,
        "k2": k2,
        "k3": k3,
        "k4": k4,
        "k5": k5,
        "k6": k6,
        "k7": k7,
        "k8": k8,
    }


def walk(node: dict[str, Any]) -> list[dict[str, Any]]:
    return [node] + [n for child in node.get("Plans", []) for n in walk(child)]


def looped(tree: dict[str, Any]) -> bool:
    """The join reads payments once per ride, so loops above 1 can be shown."""
    return any(
        n["Actual Loops"] > 1 and n.get("Relation Name") == "payments" for n in walk(tree)
    )


def main(mutate: bool = False) -> int:
    return pg.server(lambda conn: capture(conn, mutate), MUTANT if mutate else OUT)
