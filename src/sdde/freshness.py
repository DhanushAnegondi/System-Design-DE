"""D5: expectations, lateness and learned volume from run rows, on an in-process DuckDB.

The seed and the limits are ours (content/claims/d5.md). The SQL is in
sql/freshness-volume-anomaly-checks/. The checker only reads, and takes `as_of` instead of a clock.
"""

from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "freshness-volume-anomaly-checks"
FEED = "rides"
FIRST_DAY = date(2026, 9, 28)  # a Monday, 8 weeks before the judged week
OFFSETS = (-20, 10, 0, 20, -10, 0, 10, -20)  # one per week; median 0
STALE_AFTER_MINUTES = 180

Row = dict[str, Any]


class NotExpected(LookupError):
    """No expectation row: nothing was judged, which is never a pass."""


def run(
    day: date,
    row_count: int | None,
    *,
    feed: str = FEED,
    attempt: int = 1,
    status: str = "success",
    finished_at: datetime | None = None,
    newest_event_at: datetime | None = None,
) -> Row:
    """A run row. By default: finished 02:00 the next day, newest event 23:50 on the data day."""
    if finished_at is None and status != "running":
        finished_at = datetime.combine(day, time(2, 0)) + timedelta(days=1)
    if newest_event_at is None and row_count:
        newest_event_at = datetime.combine(day, time(23, 50))
    return {
        "feed": feed,
        "data_day": day,
        "attempt": attempt,
        "status": status,
        "finished_at": finished_at,
        "row_count": row_count,
        "newest_event_at": newest_event_at,
    }


def history() -> list[Row]:
    """8 weeks of one successful run a day: 1000 on weekdays, 400 at weekends, plus the offset."""
    days = [FIRST_DAY + timedelta(days=n) for n in range(56)]
    return [
        run(day, (1000 if day.weekday() < 5 else 400) + OFFSETS[n // 7])
        for n, day in enumerate(days)
    ]


def judged_week() -> list[Row]:
    def at(day: int, hour: int, minute: int = 0) -> datetime:
        return datetime(2026, 11, day, hour, minute)

    return [
        run(date(2026, 11, 23), None, status="failed", finished_at=at(24, 2, 10)),
        run(date(2026, 11, 23), 1000, attempt=2, finished_at=at(24, 2, 40)),
        run(date(2026, 11, 24), 610),
        # 2026-11-25: the load never ran, so there is no row
        run(date(2026, 11, 26), 1000, finished_at=at(27, 5, 40)),
        run(date(2026, 11, 27), 0),  # success, no rows, so no newest event
        run(date(2026, 11, 28), 400),
    ]


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute((SQL / "schema.sql").read_text("utf-8"))
    return con


def expect(con: duckdb.DuckDBPyConnection, day: date, feed: str = FEED) -> None:
    """Due 03:00 UTC the next day. Writing it again changes nothing."""
    due = datetime.combine(day, time(3, 0)) + timedelta(days=1)
    con.execute("INSERT OR IGNORE INTO expected_loads VALUES (?, ?, ?)", [feed, day, due])


def add(con: duckdb.DuckDBPyConnection, rows: list[Row]) -> None:
    con.executemany(
        "INSERT INTO load_runs VALUES (?, ?, ?, ?, ?, ?, ?)", [list(r.values()) for r in rows]
    )


def seed(con: duckdb.DuckDBPyConnection, rows: list[Row]) -> None:
    """The runs, with an expectation for each of their days. A repeated key replaces the row."""
    for row in rows:
        expect(con, row["data_day"], row["feed"])
        con.execute(
            "INSERT OR REPLACE INTO load_runs VALUES (?, ?, ?, ?, ?, ?, ?)", list(row.values())
        )


def rows(con: duckdb.DuckDBPyConnection, sql: str, params: Any = None) -> list[Row]:
    cursor = con.execute(sql, params)
    assert cursor.description is not None
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def query(con: duckdb.DuckDBPyConnection, name: str, params: dict[str, Any]) -> list[Row]:
    """sql/freshness-volume-anomaly-checks/<name>.sql, run as the file has it."""
    return rows(con, (SQL / f"{name}.sql").read_text("utf-8"), params)


def newest_verdict(minutes_behind: int | None) -> str:
    if minutes_behind is None:
        return "not_judged"
    if minutes_behind < 0:
        return "fail"  # an event after the data day
    return "stale" if minutes_behind > STALE_AFTER_MINUTES else "ok"


def judge(con: duckdb.DuckDBPyConnection, day: date, as_of: datetime, feed: str = FEED) -> Row:
    params = {"feed": feed, "data_day": day, "as_of": as_of}
    arrival = query(con, "arrival", params)
    if not arrival:
        raise NotExpected(f"{feed} {day} was not expected")
    volume = query(con, "volume", params)[0]
    minutes = query(con, "newest_event", params)[0]["minutes_behind"]
    return {
        "data_day": day,
        "arrival": arrival[0]["arrival"],
        **volume,
        "minutes_behind": minutes,
        "newest": newest_verdict(minutes),
    }
