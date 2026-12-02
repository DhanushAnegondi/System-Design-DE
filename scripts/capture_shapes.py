"""M5 star, snowflake shape and one big table on PostgreSQL 16.

Run as `uv run python scripts/capture_shapes.py`. Needs Docker. Writes
sql/modeling/shapes/003_seed_300.sql and data/modeling/shapes/captured/capture.json.
`--mutate` duplicates one invoice in the one big table and writes results/batch6/mutant-shapes.json.
"""

import re
import sys
from functools import partial
from typing import Any

from sdde import pgcapture as pg
from sdde import shapes

SQL = shapes.SQL
OUT = pg.ROOT / "data" / "modeling" / "shapes" / "captured" / "capture.json"
CHANGES = pg.steps(SQL / "queries" / "changes.sql")
QUERIES = {
    name: (SQL / "queries" / f"q_{name}.sql").read_text(encoding="utf-8").strip()
    for name in shapes.LAYOUTS
}


def load(conn: pg.Conn, seed: str) -> None:
    pg.script(conn, SQL / "001_schema.sql")
    pg.script(conn, SQL / seed)
    pg.script(conn, SQL / "queries" / "load.sql")


def rows(conn: pg.Conn, step: str) -> list[list[Any]]:
    return pg.query(conn, CHANGES[step])


def changed(conn: pg.Conn, step: str) -> int:
    return pg.run(conn, CHANGES[step])["row_count"]


def practice(conn: pg.Conn, mutate: bool) -> dict[str, Any]:
    load(conn, "002_seed_practice.sql")
    if mutate:
        conn.execute(
            "INSERT INTO shapes.obt_invoice SELECT 'i1-copy', account_key, account_id, country, "
            "region, seats, plan, billing_period, euros FROM shapes.obt_invoice "
            "WHERE invoice_id = 'i1'"
        )
    queries = {
        name: {
            "sql": sql,
            "joins": len(re.findall(r"\bJOIN\b", sql)),
            "rows": pg.query(conn, sql),
        }
        for name, sql in QUERIES.items()
    }
    seats = {
        "one_big_table_sum": rows(conn, "seats_one_big_table")[0][0],
        "one_row_per_account_sum": rows(conn, "seats_one_row_per_account")[0][0],
    }
    correction: dict[str, Any] = {}
    for name, sql in QUERIES.items():
        step = f"correct_{name}"
        correction[name] = {"sql": CHANGES[step], "rows_changed": changed(conn, step)}
        correction[name]["rows"] = pg.query(conn, sql)

    pg.script(conn, SQL / "queries" / "load.sql")  # tasks 3 and 4 start from the original rows
    old = rows(conn, "obt_old_rows")
    for step in ("close_old_version", "add_new_version", "add_fact", "add_obt_row"):
        changed(conn, step)
    history: dict[str, Any] = {
        name: rows(conn, name)
        for name in ("at_time", "today", "wide_query_at_time", "wide_query_today")
    }
    history["obt_written_at_load"] = rows(conn, "obt_by_region")
    history["obt_old_rows_changed_by_the_move"] = sum(
        a != b for a, b in zip(old, rows(conn, "obt_old_rows"), strict=True)
    )
    history["obt_joined_to_current_account"] = rows(conn, "obt_joined_to_current_account")
    history["obt_rows_rewritten_for_today"] = changed(conn, "obt_rewrite_for_today")
    history["obt_after_rewrite"] = rows(conn, "obt_by_region")
    return {"queries": queries, "correction": correction, "history": history, "seats": seats}


def sizes(conn: pg.Conn, table: str) -> dict[str, int]:
    name = f"shapes.{table}"
    row = pg.query(
        conn,
        "SELECT pg_relation_size(%s::regclass), pg_total_relation_size(%s::regclass), "
        "pg_stat_get_dead_tuples(%s::regclass::oid)",
        (name, name, name),
    )[0]
    return dict(zip(("relation_size", "total_size", "dead_tuples"), row, strict=True))


def sized(conn: pg.Conn) -> dict[str, Any]:
    load(conn, "003_seed_300.sql")
    names = sorted({t for tables in shapes.LAYOUTS.values() for t in tables})
    for name in names:
        conn.execute(f"VACUUM ANALYZE shapes.{name}")  # type: ignore[arg-type]
    tables: dict[str, Any] = {}
    for name in names:
        size = sizes(conn, name)
        tables[name] = {
            "rows": pg.query(conn, f"SELECT count(*) FROM shapes.{name}")[0][0],
            "relation_size": size["relation_size"],
            "total_size": size["total_size"],
            "indexes": [
                r[0]
                for r in pg.query(
                    conn,
                    "SELECT indexname FROM pg_indexes WHERE schemaname = 'shapes' "
                    "AND tablename = %s ORDER BY indexname",
                    (name,),
                )
            ],
        }
    results = {name: pg.query(conn, sql) for name, sql in QUERIES.items()}
    explain = {
        name: [
            r[0]
            for r in pg.query(
                conn, f"EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, SUMMARY OFF, COSTS OFF) {sql}"
            )
        ]
        for name, sql in QUERIES.items()
    }
    correction: dict[str, Any] = {}
    for layout, table in (
        ("snowflake", "dim_country"),
        ("star", "dim_account"),
        ("obt", "obt_invoice"),
    ):
        before = sizes(conn, table)
        count = changed(conn, f"correct_{layout}")
        conn.execute("SELECT pg_stat_force_next_flush()")
        after = sizes(conn, table)
        conn.execute(f"VACUUM shapes.{table}")  # type: ignore[arg-type]
        correction[table] = {
            "rows_changed": count,
            "before_update": before,
            "after_update": after,
            "after_vacuum": sizes(conn, table),
        }
    return {
        "tables": tables,
        "layouts": {k: list(v) for k, v in shapes.LAYOUTS.items()},
        "results": results,
        "explain": explain,
        "correction": correction,
    }


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    files = sorted(SQL.rglob("*.sql"))
    return {
        "sql": {
            p.name: p.read_text(encoding="utf-8") for p in files if p.name != "003_seed_300.sql"
        },
        "practice": practice(conn, mutate),
        "sized": sized(conn),
        "estimate": shapes.estimate(),
    }


def main(mutate: bool = False) -> int:
    seed = pg.inserts("shapes", shapes.rows_300(), "scripts/capture_shapes.py")
    (SQL / "003_seed_300.sql").write_text(seed, encoding="utf-8", newline="\n")
    out = pg.ROOT / "results" / "batch6" / "mutant-shapes.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
