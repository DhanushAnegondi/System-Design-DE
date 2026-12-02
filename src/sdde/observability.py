"""D6: run records, silent runs, downstream datasets and one alert per problem, on DuckDB.

The seed and the rules are ours (content/claims/d6.md). The SQL is in
sql/pipeline-observability-lineage/. One alert job opens and closes alerts. Every time is passed in.
"""

from datetime import date, datetime
from pathlib import Path
from threading import Timer
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "pipeline-observability-lineage"
DAY = date(2026, 11, 28)
DAY_BEFORE = date(2026, 11, 27)
CLEAN = "build_rides_clean"
# job: (dataset it reads, dataset it writes)
JOBS = {
    CLEAN: ("rides_raw", "rides_clean"),
    "build_revenue": ("rides_clean", "revenue_daily"),
    "build_station_usage": ("rides_clean", "station_usage"),
    "publish_dashboard": ("revenue_daily", "revenue_dashboard"),
}

Row = dict[str, Any]


def rows(con: duckdb.DuckDBPyConnection, sql: str, params: Any = None) -> list[Row]:
    cursor = con.execute(sql, params)
    assert cursor.description is not None
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def statement(name: str) -> str:
    return (SQL / f"{name}.sql").read_text("utf-8")


def start(
    con: duckdb.DuckDBPyConnection,
    run_id: str,
    job: str,
    data_day: date,
    attempt: int,
    at: datetime,
    heartbeat_at: datetime | None = None,
) -> None:
    """The run row and its declared datasets, in one transaction, before any work."""
    source, target = JOBS[job]
    con.begin()
    try:
        con.execute(
            "INSERT INTO runs (run_id, job, data_day, attempt, status, started_at, heartbeat_at, "
            "rows_in, code_version) VALUES (?, ?, ?, ?, 'running', ?, ?, NULL, 'c41a9f2')",
            [run_id, job, data_day, attempt, at, heartbeat_at or at],
        )
        con.execute("INSERT INTO run_inputs VALUES (?, ?)", [run_id, source])
        con.execute("INSERT INTO run_outputs VALUES (?, ?)", [run_id, target])
        con.commit()
    except BaseException:
        con.rollback()
        raise


def finish(
    con: duckdb.DuckDBPyConnection,
    run_id: str,
    status: str,
    at: datetime,
    rows_out: int | None = None,
    error: str | None = None,
) -> int:
    """Rows changed: 0 when the run was not `running` any more."""
    params = {
        "status": status,
        "as_of": at,
        "rows_out": rows_out,
        "error": error,
        "run_id": run_id,
    }
    changed = con.execute(statement("finish"), params).fetchone()
    assert changed is not None
    return changed[0]


def connect() -> duckdb.DuckDBPyConnection:
    """The seed: one successful run of each job for the day before, which gives the edges."""
    con = duckdb.connect()
    con.execute(statement("schema"))
    for n, job in enumerate(JOBS):
        run_id = f"run-{n + 1:03}"
        start(con, run_id, job, DAY_BEFORE, 1, datetime(2026, 11, 28, 2, 10 * n))
        finish(con, run_id, "success", datetime(2026, 11, 28, 2, 10 * n + 8), 1000 if not n else 10)
    return con


def silent(con: duckdb.DuckDBPyConnection, as_of: datetime) -> list[Row]:
    return rows(con, statement("silent"), {"as_of": as_of})


def downstream(con: duckdb.DuckDBPyConnection, dataset: str, seconds: float = 10) -> list[str]:
    """Interrupted after `seconds`, so a query that loops fails instead of hanging."""
    timer = Timer(seconds, con.interrupt)
    timer.start()
    try:
        return [r["dataset"] for r in rows(con, statement("downstream"), {"dataset": dataset})]
    finally:
        timer.cancel()


def open_alerts(con: duckdb.DuckDBPyConnection, as_of: datetime) -> None:
    con.execute(statement("open_alert"), {"as_of": as_of})


def close_alerts(con: duckdb.DuckDBPyConnection, as_of: datetime) -> None:
    con.execute(statement("close_alert"), {"as_of": as_of})


def send(con: duckdb.DuckDBPyConnection, as_of: datetime) -> int:
    """The second step: open, not yet notified. A crash before the update would send again."""
    waiting = "WHERE closed_at IS NULL AND notified_at IS NULL"
    found = len(rows(con, f"SELECT job FROM alerts {waiting}"))
    # the message itself would go out here; nothing is sent by this capture
    con.execute(f"UPDATE alerts SET notified_at = ? {waiting}", [as_of])
    return found


def alerts(con: duckdb.DuckDBPyConnection) -> list[Row]:
    return rows(con, "SELECT * FROM alerts ORDER BY job, data_day, kind")


def one_run(con: duckdb.DuckDBPyConnection, run_id: str) -> Row:
    return rows(con, "SELECT * FROM runs WHERE run_id = ?", [run_id])[0]
