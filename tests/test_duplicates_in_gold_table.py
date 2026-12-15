"""G2 duplicate rows in gold: the SQL the sheet prints, run on a real in-process DuckDB.

Every expected value is worked by hand from the seed: 3 days of 20 rides at s7 (350 cents),
8 at s1 (300) and 8 at s4 (500), with two station rows for s7.
"""

import re
import sys
from pathlib import Path
from typing import Any

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "duplicates-in-gold-table"
DATA = ROOT / "data" / "duplicates-in-gold-table"

import capture_duplicates_in_gold_table as capture_g2  # noqa: E402

from sdde import gold_duplicates as g  # noqa: E402

S7_RIDES = 60  # 3 days x 20


@pytest.fixture
def con() -> duckdb.DuckDBPyConnection:
    return g.seeded()


def statements(text: str) -> str:
    return " ".join(text.split()).rstrip(";")


def per_day(con: duckdb.DuckDBPyConnection, table: str) -> list[tuple[Any, ...]]:
    return con.execute(
        f"SELECT ride_date::VARCHAR, sum(fare_cents) FROM {table} GROUP BY 1 ORDER BY 1"
    ).fetchall()


def gold(con: duckdb.DuckDBPyConnection) -> list[tuple[Any, ...]]:
    return con.execute("SELECT * FROM gold_rides ORDER BY ALL").fetchall()


def count(con: duckdb.DuckDBPyConnection, sql: str) -> int:
    row = con.execute(sql).fetchone()
    assert row is not None
    return row[0]


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "g2.md").read_text("utf-8")
    blocks = re.findall(r"```sql\n(.*?)```", sheet, re.S)
    assert len(blocks) == 3
    for name, block in zip(("first_look", "tie_check", "repair"), blocks, strict=True):
        assert statements((SQL / f"{name}.sql").read_text("utf-8")) == statements(block), name


def test_the_join_doubles_the_rides_of_the_duplicated_station(
    con: duckdb.DuckDBPyConnection,
) -> None:
    assert count(con, "SELECT count(*) FROM silver_rides") == 108  # 3 x (20 + 8 + 8)
    assert count(con, "SELECT count(*) FROM gold_rides") == 168  # 108 + 60
    assert count(con, "SELECT count(*) FROM gold_rides WHERE ride_id = 'r103'") == 2
    # 20 x 350 + 8 x 300 + 8 x 500 = 13,400 a day; s7 counted twice adds 7,000
    assert per_day(con, "silver_rides") == [(f"2026-11-{d}", 13400) for d in (10, 11, 12)]
    assert per_day(con, "gold_rides") == [(f"2026-11-{d}", 20400) for d in (10, 11, 12)]


def test_the_first_look_finds_the_boundary(con: duckdb.DuckDBPyConnection) -> None:
    found = g.run(con, "first_look")
    by_step: dict[str, list[tuple[str, int]]] = {}
    for step, key, copies in found:
        by_step.setdefault(step, []).append((key, copies))
    assert sorted(by_step) == ["gold_rides", "stations"]  # nothing from silver
    assert by_step["stations"] == [("s7", 2)]
    assert len(by_step["gold_rides"]) == S7_RIDES
    assert ("r103", 2) in by_step["gold_rides"]
    assert {copies for _, copies in by_step["gold_rides"]} == {2}


def test_repair_leaves_one_row_per_ride(con: duckdb.DuckDBPyConnection) -> None:
    keys = "SELECT DISTINCT ride_id FROM gold_rides ORDER BY 1"
    before = con.execute(keys).fetchall()
    result = g.repair(con)
    assert result == {
        "status": "repaired",
        "bad_rebuilt_distinct": [60, 60, 60],
        "gold_rows_of_bad_keys": 120,
        "deleted": 120,
    }
    assert count(con, "SELECT count(*) FROM gold_rides") == 108
    assert count(con, "SELECT count(DISTINCT ride_id) FROM gold_rides") == 108
    assert con.execute(keys).fetchall() == before
    assert per_day(con, "gold_rides") == per_day(con, "silver_rides")
    assert con.execute(
        "SELECT station_name, fare_cents FROM gold_rides WHERE ride_id = 'r103'"
    ).fetchall() == [("Harbour Quay North", 350)]  # the newer station row
    assert [r for r in g.run(con, "first_look") if r[0] == "gold_rides"] == []


def test_a_second_run_changes_nothing(con: duckdb.DuckDBPyConnection) -> None:
    g.repair(con)
    after = gold(con)
    assert g.repair(con) == {
        "status": "repaired",
        "bad_rebuilt_distinct": [0, 0, 0],
        "gold_rows_of_bad_keys": 0,
        "deleted": 0,
    }
    assert gold(con) == after


def test_a_bad_key_missing_from_silver_stops_the_repair(con: duckdb.DuckDBPyConnection) -> None:
    con.execute("DELETE FROM silver_rides WHERE ride_id = 'r103'")
    before = gold(con)
    result = g.repair(con)
    assert result["status"] == "stopped_counts_differ"
    assert result["bad_rebuilt_distinct"] == [60, 59, 59]
    assert gold(con) == before


def test_a_row_added_before_the_delete_rolls_back(con: duckdb.DuckDBPyConnection) -> None:
    def another_writer() -> None:
        con.execute("INSERT INTO gold_rides SELECT * FROM gold_rides WHERE ride_id='r103' LIMIT 1")

    result = g.repair(con, before_delete=another_writer)
    assert result["status"] == "rolled_back"
    assert (result["gold_rows_of_bad_keys"], result["deleted"]) == (120, 121)
    assert count(con, "SELECT count(*) FROM gold_rides") == 169  # nothing was lost


def test_the_tie_check_lists_a_tie(con: duckdb.DuckDBPyConnection) -> None:
    assert g.run(con, "tie_check") == []
    con.execute(
        "INSERT INTO stations SELECT station_id, 'Other name', updated_at FROM stations "
        "WHERE station_name = 'Harbour Quay North'"
    )
    assert [(r[0], r[2]) for r in g.run(con, "tie_check")] == [("s7", 2)]
    with pytest.raises(g.Tie):
        g.repair(con)
    assert count(con, "SELECT count(*) FROM gold_rides") == 168


def test_rerun_writes_the_same_committed_bytes() -> None:
    out = capture_g2.capture()
    assert out == capture_g2.capture()
    assert (DATA / "incident.json").read_bytes() == capture_g2.dump(out).encode()
    assert out["engine"] == "DuckDB v2.0.1"
    assert out["before"]["rows"] == {"silver_rides": 108, "stations": 4, "gold_rides": 168}
    assert out["after"]["rows"] == {"silver_rides": 108, "stations": 3, "gold_rides": 108}
