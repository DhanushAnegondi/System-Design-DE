"""I3: the SQL the slow-pipeline-incident sheet prints, and its arithmetic, on DuckDB.

The seed is ours (content/claims/i3.md). The SQL is in sql/slow-pipeline-incident/.
Flink behaviour is not run here; it stays on the cards.
"""

from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "slow-pipeline-incident"
FIRST_MINUTE = datetime(2026, 11, 27, 16, 55)
EVENT_START = datetime(2026, 11, 27, 17, 0)
STATIONS = tuple(f"S{n}" for n in range(1, 9))
MINUTES = 10  # 16:55 to 17:04


def seeded() -> duckdb.DuckDBPyConnection:
    """Raw events (2 a minute per station; from 17:00 S7 has 7), then the two jobs' tables."""
    con = duckdb.connect()
    con.execute((SQL / "schema.sql").read_text("utf-8"))
    events: list[tuple[str, str, datetime]] = []
    for minute in range(MINUTES):
        start = FIRST_MINUTE + timedelta(minutes=minute)
        for index, station in enumerate(STATIONS, start=1):
            for k in range(7 if station == "S7" and start >= EVENT_START else 2):
                second = (index * 7 + k * 8) % 60
                events.append(
                    (f"e{len(events) + 1:03d}", station, start + timedelta(seconds=second))
                )
    con.executemany("INSERT INTO ride_events VALUES (?, ?, ?)", [list(e) for e in events])
    con.execute((SQL / "build.sql").read_text("utf-8"))
    return con


def run(con: duckdb.DuckDBPyConnection, name: str, **params: Any) -> list[tuple[Any, ...]]:
    """sql/slow-pipeline-incident/<name>.sql, run as the file has it; `$name` marks are bound."""
    return con.execute((SQL / f"{name}.sql").read_text("utf-8"), params or None).fetchall()


def hot_load(hot: float, total: float, subtasks: int, split: bool = False) -> float:
    """Events a second the busiest subtask must take; a split key spreads every event evenly."""
    return total / subtasks if split else hot + (total - hot) / subtasks


def rest_load(hot: float, total: float, subtasks: int) -> float:
    """Events a second each of the other subtasks is sent (the hot key is on one subtask)."""
    return (total - hot) / subtasks


def capacity(total: float, load: float, per_subtask: float = 500) -> float:
    """Events a second the job reads when its busiest subtask can do `per_subtask` of `load`."""
    return total * per_subtask / load


def seconds(backlog: float, net_rate: float) -> float:
    return backlog / net_rate
