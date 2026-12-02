"""G2: duplicate rows in a gold table, and the repair the sheet prints, on an in-process DuckDB.

The seed is ours (content/claims/g2.md). The SQL is in sql/duplicates-in-gold-table/.
"""

from collections.abc import Callable
from datetime import date, datetime
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "duplicates-in-gold-table"
DAYS = (date(2026, 11, 10), date(2026, 11, 11), date(2026, 11, 12))
RIDES_PER_DAY = (("s7", 20, 350), ("s1", 8, 300), ("s4", 8, 500))  # station, rides, fare in cents
STATIONS = (
    ("s1", "Central", datetime(2026, 11, 1, 5, 0)),
    ("s4", "Old Mill", datetime(2026, 11, 1, 5, 0)),
    ("s7", "Harbour Quay", datetime(2026, 11, 1, 5, 0)),
    # the rename, added as a second row instead of an update
    ("s7", "Harbour Quay North", datetime(2026, 11, 10, 5, 0)),
)


class Tie(RuntimeError):
    """Two station rows share an id and a time, so "the latest row" would be a guess."""


def seeded() -> duckdb.DuckDBPyConnection:
    """Silver, stations with two rows for s7, and gold as the plain join builds it."""
    con = duckdb.connect()
    con.execute((SQL / "schema.sql").read_text("utf-8"))
    rides = [
        (station, day, fare)
        for day in DAYS
        for station, count, fare in RIDES_PER_DAY
        for _ in range(count)
    ]
    con.executemany(
        "INSERT INTO silver_rides VALUES (?, ?, ?, ?, 1)",
        [(f"r{101 + n}", day, station, fare) for n, (station, day, fare) in enumerate(rides)],
    )
    con.executemany("INSERT INTO stations VALUES (?, ?, ?)", [list(row) for row in STATIONS])
    con.execute((SQL / "build.sql").read_text("utf-8"))
    return con


def run(con: duckdb.DuckDBPyConnection, name: str) -> list[tuple[Any, ...]]:
    """sql/duplicates-in-gold-table/<name>.sql, run as the file has it."""
    return con.execute((SQL / f"{name}.sql").read_text("utf-8")).fetchall()


def repair(
    con: duckdb.DuckDBPyConnection, before_delete: Callable[[], None] = lambda: None
) -> dict[str, Any]:
    """The printed block, statement by statement, with the two stops the sheet describes.

    `before_delete` runs between the count and the transaction: a test's second writer.
    """
    if run(con, "tie_check"):
        raise Tie("stations has two rows with the same station_id and updated_at")
    bad, rebuilt, three, expected, begin, delete, insert, commit = con.extract_statements(
        (SQL / "repair.sql").read_text("utf-8")
    )

    def one(statement: duckdb.Statement) -> tuple[Any, ...]:
        row = con.execute(statement).fetchone()
        assert row is not None
        return row

    con.execute(bad)
    con.execute(rebuilt)
    counts = list(one(three))
    result: dict[str, Any] = {"status": "stopped_counts_differ", "bad_rebuilt_distinct": counts}
    if len(set(counts)) != 1:
        return result
    result["gold_rows_of_bad_keys"] = one(expected)[0]
    before_delete()
    con.execute(begin)
    result["deleted"] = one(delete)[0]
    if result["deleted"] != result["gold_rows_of_bad_keys"]:
        con.execute("ROLLBACK")
        result["status"] = "rolled_back"
        return result
    con.execute(insert)
    con.execute(commit)
    result["status"] = "repaired"
    return result
