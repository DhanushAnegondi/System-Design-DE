"""G14: observability for 500 pipelines, the SQL the sheet prints, on an in-process DuckDB.

The seeds are ours (content/claims/g14.md). The SQL is in sql/pipeline-observability-at-500/.
The run is DuckDB: the production store is PostgreSQL, which also holds the partial index
(partial_index_pg.sql) that DuckDB 2.0 cannot build.
"""

from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "pipeline-observability-at-500"
HOUR, DAY = timedelta(hours=1), timedelta(days=1)
Pipeline = tuple[
    str, str, int, timedelta, timedelta, bool
]  # id, team, tier, period, due_after, active
Row = tuple[Any, ...]

# The night `rides_raw` stops: 12 hourly readers, one of which feeds the daily finance table.
NIGHT_PIPELINES: tuple[Pipeline, ...] = (
    ("rides_raw", "ingest", 3, HOUR, timedelta(minutes=20), True),
    ("trips_clean", "ride-data", 2, HOUR, timedelta(minutes=20), True),
    ("trip_durations", "ride-data", 3, HOUR, timedelta(minutes=20), True),
    ("station_usage", "ops", 3, HOUR, timedelta(minutes=20), True),
    ("bike_availability", "ops", 2, HOUR, timedelta(minutes=20), True),
    ("rebalancing", "ops", 3, HOUR, timedelta(minutes=20), True),
    ("battery_health", "fleet", 3, HOUR, timedelta(minutes=20), True),
    ("rider_sessions", "growth", 3, HOUR, timedelta(minutes=20), True),
    ("rider_cohorts", "growth", 3, HOUR, timedelta(minutes=20), True),
    ("promo_usage", "growth", 3, HOUR, timedelta(minutes=20), True),
    ("zone_demand", "planning", 3, HOUR, timedelta(minutes=20), True),
    ("weather_join", "planning", 3, HOUR, timedelta(minutes=20), True),
    ("fares_hourly", "finance", 2, HOUR, timedelta(minutes=20), True),
    ("finance_revenue", "finance", 1, DAY, timedelta(hours=6), True),
)
NIGHT_EDGES = tuple(("rides_raw", p[0]) for p in NIGHT_PIPELINES[1:13]) + (
    ("fares_hourly", "finance_revenue"),
)


def read(name: str) -> str:
    return (SQL / f"{name}.sql").read_text("utf-8")


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute(read("schema"))
    return con


def run(con: duckdb.DuckDBPyConnection, name: str, **params: Any) -> list[Row]:
    """sql/pipeline-observability-at-500/<name>.sql, run as the file has it."""
    return con.execute(read(name), params or None).fetchall()


def add_registry(
    con: duckdb.DuckDBPyConnection,
    pipelines: list[Pipeline] | tuple[Pipeline, ...],
    edges: list[tuple[str, str]] | tuple[tuple[str, str], ...],
) -> None:
    con.executemany(
        "INSERT INTO pipelines VALUES (?, ?, ?, ?, ?, ?, NULL)", [list(p) for p in pipelines]
    )
    if edges:  # executemany refuses an empty list
        con.executemany("INSERT INTO dependencies VALUES (?, ?)", [list(e) for e in edges])


def set_page_tiers(con: duckdb.DuckDBPyConnection) -> None:
    """The deploy job's write: page_tier from the page-tier query."""
    run(con, "page_tier")


def expect(
    con: duckdb.DuckDBPyConnection, pid: str, start: datetime, delivered: datetime | None
) -> None:
    """One hand-set expectation row: end and due time come from the pipeline's registry row."""
    con.execute(
        "INSERT INTO expectations (pipeline_id, period_start, period_end, due_at, delivered_at) "
        "SELECT pipeline_id, ?, ? + period, ? + period + due_after, ? "
        "FROM pipelines WHERE pipeline_id = ?",
        [start, start, start, delivered, pid],
    )


def generate(con: duckdb.DuckDBPyConnection, from_day: datetime, as_of: datetime) -> int:
    """Run the generator; returns how many expectation rows it added."""
    before = con.execute("SELECT count(*) FROM expectations").fetchone()
    run(con, "generate", from_day=from_day, as_of=as_of)
    after = con.execute("SELECT count(*) FROM expectations").fetchone()
    assert before is not None and after is not None
    return after[0] - before[0]


def deliver(
    con: duckdb.DuckDBPyConnection,
    pid: str,
    start: datetime,
    at: datetime,
    end: datetime | None = None,
) -> int:
    """The mark; returns how many rows it changed (0 when a first delivery is already there).
    A run knows its own period; `end` defaults to the registry's period for the pipeline."""
    if end is None:
        row = con.execute(
            "SELECT ? + period FROM pipelines WHERE pipeline_id = ?", [start, pid]
        ).fetchone()
        assert row is not None
        end = row[0]
    rows = run(con, "deliver", finished_at=at, pipeline_id=pid, period_start=start, period_end=end)
    return rows[0][0]


def without_hold(roots_sql: str) -> str:
    """roots.sql as it was before the catch-up hold: a delivered late upstream explains nothing."""
    hold = (
        "\n         OR (u.delivered_at > u.due_at"
        " AND u.delivered_at > $as_of - INTERVAL '30 minutes')"
    )
    assert hold in roots_sql
    return roots_sql.replace(hold, "")


def evaluate(con: duckdb.DuckDBPyConnection, as_of: datetime) -> dict[str, Any]:
    """One evaluator pass: roots, open, close, notify. Page tier 1 pages, 2 and 3 ticket."""
    sql = read("roots").rstrip().rstrip(";")
    con.execute("CREATE OR REPLACE TEMP TABLE roots_now AS " + sql, {"as_of": as_of})
    run(con, "open_alerts", as_of=as_of)
    run(con, "close_alerts", as_of=as_of)
    opened = con.execute(
        "SELECT pipeline_id FROM alerts WHERE opened_at = ? AND closed_at IS NULL ORDER BY 1",
        [as_of],
    ).fetchall()
    closed = con.execute(
        "SELECT pipeline_id, close_reason FROM alerts WHERE closed_at = ? ORDER BY 1", [as_of]
    ).fetchall()
    notify = con.execute(
        "SELECT a.pipeline_id, p.team, a.page_tier, "
        "CASE WHEN a.page_tier = 1 THEN 'page' ELSE 'ticket' END "
        "FROM alerts a JOIN pipelines p USING (pipeline_id) "
        "WHERE a.closed_at IS NULL AND a.notified_at IS NULL ORDER BY a.page_tier, a.pipeline_id"
    ).fetchall()
    con.execute(
        "UPDATE alerts SET notified_at = ? WHERE closed_at IS NULL AND notified_at IS NULL", [as_of]
    )
    return {"opened": [r[0] for r in opened], "closed": closed, "notify": notify}


def seed_night(con: duckdb.DuckDBPyConnection) -> None:
    """158 expectation rows: 12 hourly periods (18:00 on the 28th to 05:00) for each of the 13
    hourly pipelines, plus the finance table's two days. `rides_raw` and its readers delivered the
    hours 18:00 to 22:00, each 10 minutes after the hour ended; nothing since."""
    add_registry(con, NIGHT_PIPELINES, NIGHT_EDGES)
    first = datetime(2026, 11, 28, 18)
    for pid, *_ in NIGHT_PIPELINES[:13]:
        for n in range(12):
            start = first + n * HOUR
            expect(con, pid, start, start + HOUR + timedelta(minutes=10) if n < 5 else None)
    expect(con, "finance_revenue", datetime(2026, 11, 27), datetime(2026, 11, 28, 5, 40))
    expect(con, "finance_revenue", datetime(2026, 11, 28), None)
    set_page_tiers(con)
