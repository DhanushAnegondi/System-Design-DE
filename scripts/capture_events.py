"""M8 events and semi-structured data on PostgreSQL 16: `uv run python scripts/capture_events.py`.

Needs Docker. Writes data/modeling/events/captured/capture.json. `--mutate` removes the loader's
version check and writes results/batch8/mutant-m8.json.
"""

import sys
from functools import partial
from typing import Any

from sdde import events
from sdde import pgcapture as pg

SQL = events.SQL
OUT = pg.ROOT / "data" / "modeling" / "events" / "captured" / "capture.json"
CHECKS = pg.steps(SQL / "queries" / "checks.sql")
QUERIES = (
    "flat",
    "latest",
    "json_vs_jsonb",
    "same_content",
    "null_vs_missing",
    "per_delivery",
    "generated",
)


def state(conn: pg.Conn) -> dict[str, Any]:
    return {
        name: pg.query(conn, CHECKS[f"state_{name}"]) for name in ("outcome", "event", "reading")
    } | {name: pg.query(conn, CHECKS[name])[0][0] for name in ("door_total", "door_total_joined")}


def counts(conn: pg.Conn) -> dict[str, int]:
    return dict(zip(("event", "reading", "outcome"), pg.query(conn, CHECKS["counts"])[0],
                    strict=True))  # fmt: skip


def crash(conn: pg.Conn) -> dict[str, Any]:
    """d1 parsed in a second session that is closed before it commits."""
    cut = pg.session()
    cut.execute("BEGIN")
    events.load(cut, 1, events.V1)
    inside = counts(cut)
    cut.close()
    return {"inside": inside, "after": counts(conn)}


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    conn.execute("SET TimeZone = 'UTC'")
    pg.script(conn, SQL / "001_schema.sql")
    pg.script(conn, SQL / "002_deliveries.sql")
    deliveries = pg.run(
        conn, "SELECT ingest_id, received_at::text, body_text FROM events.raw_delivery ORDER BY 1"
    )
    cut = crash(conn)
    check = not mutate
    events.parse(conn, "not_parsed", events.V1, check)
    first = state(conn)
    before = pg.run(conn, CHECKS["f2_average"])
    events.parse(conn, "rejected", events.V2, check)
    after = state(conn)
    events.parse(conn, "rejected", events.V2, check)
    return {
        "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.rglob("*.sql"))},
        "deliveries": deliveries["rows"],
        "crash": cut,
        "first_run": first,
        "f2_before": before,
        "after_v2": after,
        "again": state(conn),
        "f2_after": pg.run(conn, CHECKS["f2_average"]),
        "queries": {name: pg.run(conn, CHECKS[name]) for name in QUERIES},
        "cast_error": events.refusal(conn, CHECKS["cast_n_a"]),
        "estimate": events.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch8" / "mutant-m8.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
