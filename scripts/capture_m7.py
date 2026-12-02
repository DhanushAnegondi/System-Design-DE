"""M7 physical layout on PostgreSQL 16: `uv run python scripts/capture_patterns.py m7`.

Needs Docker. Writes sql/modeling/layout/002_seed.sql and
data/modeling/layout/captured/capture.json. `--mutate` drops the loader's version condition and
writes results/batch7/mutant-m7.json.
"""

import sys
from functools import partial
from typing import Any

import psycopg

from sdde import layout
from sdde import pgcapture as pg

SQL = layout.SQL
OUT = pg.ROOT / "data" / "modeling" / "layout" / "captured" / "capture.json"
CONDITION = "WHERE ride_key.version < EXCLUDED.version\n"
EXPLAIN = "EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF) "
CHECKS = pg.steps(SQL / "queries" / "checks.sql")


def queries(conn: pg.Conn) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for name in layout.QUERIES:
        sql = (SQL / "queries" / f"q_{name.lower()}.sql").read_text(encoding="utf-8").strip()
        seen: dict[str, Any] = {}
        for schema in layout.LAYOUTS:
            conn.execute(f"SET search_path = {schema}, layout")  # type: ignore[arg-type]
            rows = pg.query(conn, sql)  # first run warms the cache, so the plan shows hits
            lines = [r[0] for r in pg.query(conn, EXPLAIN + sql)]
            seen[schema] = {"rows": rows, "explain": lines} | layout.read_plan(lines)
        out[name] = {"sql": sql, "layouts": seen}
    conn.execute("RESET search_path")
    return out


def refusal(conn: pg.Conn, sql: str) -> dict[str, str | None]:
    """The error the server raised, with its own words."""
    try:
        conn.execute(sql)  # type: ignore[arg-type]
    except psycopg.Error as exc:
        return {
            "sql": sql,
            "sqlstate": exc.sqlstate,
            "error": exc.diag.message_primary,
            "detail": exc.diag.message_detail,
        }
    raise RuntimeError(f"the statement was accepted: {sql}")


def checks(conn: pg.Conn) -> dict[str, Any]:
    refused = refusal(conn, CHECKS["add_ride_dated_2027"])
    plain = refusal(conn, CHECKS["same_id_plain"])
    monthly = pg.run(conn, CHECKS["same_id_monthly"])
    monthly["rows_for_id"] = pg.query(conn, CHECKS["count_for_id"])[0][0]
    return {
        "no_partition": refused,
        "duplicate_id": {"plain": plain, "monthly": monthly},
        "practice": {
            "between_keeps_09_00_on_the_30th": pg.query(conn, CHECKS["between_the_30th"])[0][0],
            "range_keeps_09_00_on_the_30th": pg.query(conn, CHECKS["range_the_30th"])[0][0],
            "cutoff_24_months_before_2026_11_27": pg.query(conn, CHECKS["cutoff"])[0][0],
        },
    }


def loader(conn: pg.Conn, mutate: bool) -> list[dict[str, Any]]:
    upsert = layout.L["upsert_key"]
    if mutate:
        assert CONDITION in upsert
        upsert = upsert.replace(CONDITION, "")
    conn.execute("SET search_path = monthly, layout")
    out: list[dict[str, Any]] = []
    for step, message in layout.messages():
        outcome = layout.apply(conn, message, upsert, fail=step == "v4_rolled_back")
        key = pg.query(conn, layout.L["read_key"], message)
        out.append(
            {
                "step": step,
                "message": message,
                "outcome": outcome,
                "fct_rows": pg.query(conn, layout.L["rows_for_id"], message),
                "key": key[0] if key else None,
            }
        )
    conn.execute("RESET search_path")
    return out


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    pg.script(conn, SQL / "001_schema.sql")
    pg.script(conn, SQL / "002_seed.sql")
    pg.script(conn, SQL / "queries" / "load.sql")
    files = sorted(SQL.rglob("*.sql"))
    return (
        {
            "sql": {
                p.name: p.read_text(encoding="utf-8") for p in files if p.name != "002_seed.sql"
            },
            "rides": len(layout.rides()),
            "queries": queries(conn),
        }
        | checks(conn)
        | {"loader": loader(conn, mutate), "estimate": layout.estimate()}
    )


def main(mutate: bool = False) -> int:
    tables = layout.tables()
    seed = pg.inserts("layout", tables, "scripts/capture_m7.py")
    (SQL / "002_seed.sql").write_text(seed, encoding="utf-8", newline="\n")
    out = pg.ROOT / "results" / "batch7" / "mutant-m7.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
