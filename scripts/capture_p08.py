"""P08 merge and stateful merge on PostgreSQL 16.

Run as `uv run python scripts/capture_patterns.py p08` (add `--mutate` to drop the version
condition of the MERGE and write results/batch4/mutant-p08.json).
Writes sql/patterns/p08/002_seed.sql
and data/patterns/p08/captured/capture.json. Needs Docker.
"""

from typing import Any

from sdde import pgcapture as pg
from sdde import stockmerge as sm

ROOT = pg.ROOT
SQL = sm.SQL
OUT = ROOT / "data" / "patterns" / "p08" / "captured" / "capture.json"
CONDITION = "WHEN MATCHED AND s.source_version > t.source_version THEN"
Q = pg.steps(SQL / "queries" / "q_p08.sql")
merge_sql = sm.MERGE

BEFORE = [
    ("S1", "milk", 12, 3),
    ("S1", "eggs", 30, 5),
    ("S2", "milk", 8, 2),
    ("S2", "bread", 4, 7),
    ("S3", "milk", 5, 2),
]


def upsert(store: str, product: str, count: int, version: int, unit: str = "unit") -> sm.Raw:
    return (store, product, "upsert", count, unit, version)


def delete(store: str, product: str, version: int) -> sm.Raw:
    return (store, product, "delete", None, "unit", version)


RUN_1 = [
    upsert("S1", "milk", 9, 4),
    upsert("S1", "eggs", 30, 5),
    upsert("S2", "bread", 6, 6),
    upsert("S3", "milk", 7, 2),
    delete("S2", "milk", 3),
    upsert("S2", "juice", 15, 1),
    delete("S1", "yogurt", 2),
]
RUN_2 = [upsert("S2", "milk", 10, 2), upsert("S1", "milk", 11, 5)]


def seed_rows() -> dict[str, list[dict[str, Any]]]:
    """The practice rows, 300 more stock rows and 60 changes (rule: tests/test_patterns_p08.py)."""
    stock = [
        {"store_id": s, "product": p, "qty": q, "source_version": v, "deleted": False}
        for s, p, q, v in BEFORE
    ]
    changes: list[dict[str, Any]] = []
    for i in range(300):
        store, product, qty = f"S{101 + i // 10}", f"item-{i % 10:02d}", i % 50 + 1
        stock.append(
            {
                "store_id": store,
                "product": product,
                "qty": qty,
                "source_version": 5,
                "deleted": False,
            }  # fmt: skip
        )
        if i < 60:
            new_qty, version = ((qty + 1, 6), (qty, 5), (qty + 9, 4))[i % 3]
            changes.append(
                {
                    "input_no": i + 1,
                    "store_id": store,
                    "product": product,
                    "qty": new_qty,
                    "source_version": version,
                }  # fmt: skip
            )
    return {"stock_current": stock, "seed_change": changes}


def reset(conn: pg.Conn) -> None:
    conn.execute(
        "TRUNCATE merge.stock_current, merge.merge_run, merge.merge_before, merge.run_outcome, "
        "merge.seed_change RESTART IDENTITY CASCADE"
    )
    pg.script(conn, SQL / "002_seed.sql")


def rows(conn: pg.Conn) -> list[list[Any]]:
    return pg.query(conn, Q["practice_rows"])


def row(conn: pg.Conn, store: str, product: str) -> list[list[Any]]:
    return [r for r in rows(conn) if r[:2] == [store, product]]


def send(conn: pg.Conn, batch_id: str, raw: list[sm.Raw], **options: Any) -> dict[str, Any]:
    return sm.merge_run(conn, batch_id, raw, sql=merge_sql, **options)


def runs(conn: pg.Conn) -> int:
    return len(pg.query(conn, Q["run_log"]))


def practice(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    out: dict[str, Any] = {"before": rows(conn)}
    one = send(conn, "batch-1", RUN_1)
    out |= {"run_1": one, "after_run_1": rows(conn)}
    two = send(conn, "batch-2", RUN_2)
    out |= {"run_2": two, "after_run_2": rows(conn)}
    sizes = (len(RUN_1), len(RUN_2))
    out["records"] = [
        [r[0], size, *r[1:]]
        for size, r in zip(sizes, pg.query(conn, Q["record_counts"]), strict=True)
    ]
    out["undo_1_while_2_applied"] = sm.undo(conn, one["run_no"])
    out["rows_after_refusal"] = rows(conn)
    out["undo_2"] = sm.undo(conn, two["run_no"])
    out["undo_1"] = sm.undo(conn, one["run_no"])
    out["undo_1_again"] = sm.undo(conn, one["run_no"])
    out["restored"] = rows(conn)
    send(conn, "batch-1", RUN_1)
    send(conn, "batch-2", RUN_2)
    return out | {"reapplied": rows(conn)}


def resend(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    batch = [upsert("S1", "milk", 9, 4)]
    send(conn, "r-1", batch)
    before = [rows(conn), pg.query(conn, Q["run_log"])]
    again = send(conn, "r-1", batch)
    other = send(conn, "r-1", [upsert("S1", "milk", 10, 5)])
    return {
        "status": again["status"],
        "outcomes": again["outcomes"],
        "other_content": other["status"],
        "unchanged": [rows(conn), pg.query(conn, Q["run_log"])] == before,
        "rows_checked": len(before[0]),
    }


def dedupe(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    mixed = send(
        conn,
        "mixed",
        [
            upsert("S1", "milk", 9, 4),
            upsert("S1", "milk", 7, 5),
            upsert("S1", "milk", 7, 5),
            upsert("S1", "milk", 9, 4),
        ],
    )
    out = {
        "mixed": {
            "outcomes": mixed["outcomes"],
            "row": row(conn, "S1", "milk"),
            "before_images": pg.query(conn, Q["record_counts"])[0][2],
        }
    }
    reset(conn)
    tie = send(
        conn,
        "tie",
        [upsert("S1", "milk", 9, 4), upsert("S1", "milk", 10, 4), upsert("S1", "milk", 7, 5)],
    )
    return out | {"lower_version_tie": tie | {"row": row(conn, "S1", "milk"), "runs": runs(conn)}}


def raw_merge(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    before = rows(conn)
    out: dict[str, Any] = {
        name: pg.run(conn, Q[name]) for name in ("two_updates_one_row", "two_inserts_one_key")
    }
    return out | {"rows_unchanged": rows(conn) == before}


def deletes(conn: pg.Conn) -> dict[str, Any]:
    gone, late = [delete("S2", "milk", 3)], [upsert("S2", "milk", 8, 2)]
    reset(conn)
    send(conn, "delete", gone)
    marked = {"late_upsert": send(conn, "late", late)["outcomes"], "row": row(conn, "S2", "milk")}
    resent = send(conn, "delete-again", gone)["outcomes"]
    reset(conn)
    send(conn, "delete", gone)
    with conn.transaction(force_rollback=True):
        conn.execute("DELETE FROM merge.stock_current WHERE store_id = 'S2' AND product = 'milk'")
        removed = {
            "late_upsert": send(conn, "late", late)["outcomes"],
            "row": row(conn, "S2", "milk"),
        }
    reset(conn)
    send(conn, "unseen", [delete("S1", "yogurt", 2)])
    return {
        "marked": marked,
        "resent_delete": resent,
        "removed": removed,
        "delete_unseen_key": row(conn, "S1", "yogurt"),
    }


def crash(conn: pg.Conn) -> tuple[dict[str, Any], dict[str, Any]]:
    reset(conn)
    loader = pg.session()
    pg.crashes(lambda: send(loader, "batch-1", RUN_1, fail="before_commit"))
    with pg.session() as other:
        seen: dict[str, Any] = {"seen_after_crash": rows(other), "runs_after_crash": runs(other)}
    seen["rerun"] = send(conn, "batch-1", RUN_1)["status"]
    seen["rows_after_rerun"] = rows(conn)
    reset(conn)
    pg.crashes(lambda: send(conn, "batch-1", RUN_1, fail="after_commit"))  # the reply is lost
    retry = send(conn, "batch-1", RUN_1)["status"]
    return seen, {"retry": retry, "runs": runs(conn), "rows": rows(conn)}


def recovery(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    bad = [upsert("S1", "milk", 3, 4, "case"), upsert("S3", "milk", 2, 3, "case")]
    good = [upsert("S1", "eggs", 28, 6), upsert("S1", "milk", 5, 5)]
    first = send(conn, "bad-1", bad, convert=sm.cases_as_bottles)

    def hit() -> list[list[Any]]:
        return row(conn, "S1", "milk") + row(conn, "S3", "milk")

    after_bad = hit()
    out: dict[str, Any] = {"raw_bad_batch": bad, "after_bad_run": after_bad}
    same = send(conn, "bad-1", bad)
    out["corrected_same_id"] = {"status": same["status"], "outcomes": same["outcomes"]}
    fresh = send(conn, "bad-1-new", bad)
    out["corrected_new_id"] = fresh
    out["rows_unchanged_by_corrected_code"] = hit() == after_bad
    later = send(conn, "good-2", good)
    out["undo_bad_run_first"] = sm.undo(conn, first["run_no"])
    # Scheduled applies are paused from here: the newest applied runs are undone first.
    newest_first = (("good-2", later), ("bad-1-new", fresh), ("bad-1", first))
    out["undo_order"] = [[name, sm.undo(conn, run["run_no"])] for name, run in newest_first]
    out["restored"] = rows(conn)
    out["replayed"] = [
        [name, send(conn, name, batch)["outcomes"]]
        for name, batch in (("bad-1", bad), ("bad-1-new", bad), ("good-2", good))
    ]
    return out | {"final": rows(conn), "run_log": pg.query(conn, Q["run_log"])}


def seeded(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    changes = conn.execute(
        "SELECT store_id, product, qty, source_version FROM merge.seed_change ORDER BY input_no"
    ).fetchall()
    result = send(conn, "seeded", [upsert(*change) for change in changes])
    counts: dict[str, int] = {}
    for _, outcome in result["outcomes"]:
        counts[outcome] = counts.get(outcome, 0) + 1
    return {
        "outcomes": sorted([k, v] for k, v in counts.items()),
        "rows": pg.query(conn, Q["seeded_rows"]),
    }


def estimate() -> dict[str, int]:
    """Assumed inputs: 200 stores, 3,000 products, 50,000 keys a run, 24 runs a day, 7 days."""
    return {"current_rows": 200 * 3_000, "before_image_rows": 50_000 * 24 * 7}


def capture(conn: pg.Conn) -> dict[str, Any]:
    pg.script(conn, SQL / "001_schema.sql")
    files = ("001_schema.sql", "003_merge_run.sql", "004_undo.sql")
    out: dict[str, Any] = {
        "sql": {name: (SQL / name).read_text(encoding="utf-8") for name in files},
        "practice": practice(conn),
        "resend": resend(conn),
        "dedupe": dedupe(conn),
        "raw_merge": raw_merge(conn),
        "deletes": deletes(conn),
    }
    out["crash"], out["lost_reply"] = crash(conn)
    out["recovery"] = recovery(conn)
    out["seeded"] = seeded(conn)
    return out | {"estimate": estimate()}


def main(mutate: bool = False) -> int:
    global merge_sql
    seed = pg.inserts("merge", seed_rows(), "scripts/capture_p08.py")
    (SQL / "002_seed.sql").write_text(seed, encoding="utf-8", newline="\n")
    out = OUT
    if mutate:
        assert CONDITION in merge_sql["merge"]
        unguarded = merge_sql["merge"].replace(CONDITION, "WHEN MATCHED THEN")
        merge_sql = merge_sql | {"merge": unguarded}
        out = ROOT / "results" / "batch4" / "mutant-p08.json"
    return pg.server(capture, out)
