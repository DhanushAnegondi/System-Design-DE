"""I3 slow pipeline incident: the SQL the sheet prints, run on a real in-process DuckDB.

Flink behaviour is from cards and is not run. The run proves the three printed blocks and the
sheet's arithmetic. Every expected value is worked by hand from the seed: stations S1 to S8,
one-minute windows from 16:55 to 17:04. Before 17:00 each station has 2 events a minute (16 a
minute); from 17:00 S7 has 7 and each of the other seven has 2 (21 a minute, S7 a third).
5 x 16 + 5 x 21 = 185.
"""

import re
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "slow-pipeline-incident"
DATA = ROOT / "data" / "slow-pipeline-incident"

import capture_slow_pipeline_incident as capture_i3  # noqa: E402

from sdde import slow_pipeline as sp  # noqa: E402

T = datetime
FROM, TO = T(2026, 11, 27, 17, 0), T(2026, 11, 27, 17, 5)


@pytest.fixture
def con() -> duckdb.DuckDBPyConnection:
    return sp.seeded()


def normal(text: str) -> str:
    return " ".join(text.split()).rstrip(";")


def count(con: duckdb.DuckDBPyConnection, sql: str) -> int:
    row = con.execute(sql).fetchone()
    assert row is not None
    return row[0]


def compare(con: duckdb.DuckDBPyConnection, to: datetime = TO) -> list[tuple[Any, ...]]:
    return sp.run(con, "compare", from_time=FROM, to_time=to)


def view(con: duckdb.DuckDBPyConnection) -> list[tuple[Any, ...]]:
    return con.execute("SELECT * FROM station_counts ORDER BY ALL").fetchall()


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "i3.md").read_text("utf-8")
    blocks = re.findall(r"```sql\n(.*?)```", sheet, re.S)
    assert len(blocks) == 3
    for name, block in zip(("which_key", "compare", "switch"), blocks, strict=True):
        assert normal((SQL / f"{name}.sql").read_text("utf-8")) == normal(block), name
    assert "DuckDB" in sheet  # the sheet says the run is DuckDB


def test_the_seed_is_what_the_expected_values_assume(con: duckdb.DuckDBPyConnection) -> None:
    assert count(con, "SELECT count(*) FROM ride_events") == 185
    assert count(con, "SELECT count(DISTINCT event_id) FROM ride_events") == 185
    # the live table stands in for the lagging old job: 16:55 to 17:02, 8 stations
    assert count(con, "SELECT count(*) FROM station_minute_counts") == 64
    assert count(
        con, "SELECT max(window_start) = TIMESTAMP '2026-11-27 17:02:00' FROM station_minute_counts"
    )
    # the new job: 17:00 to 17:04
    assert count(con, "SELECT count(*) FROM station_minute_counts_v2") == 40
    assert count(
        con,
        "SELECT min(window_start) = TIMESTAMP '2026-11-27 17:00:00' FROM station_minute_counts_v2",
    )
    # the live table is one lower for S7 at 17:00 (the wrong table must show)
    assert con.execute(
        "SELECT rides FROM station_minute_counts WHERE station_id = 'S7' "
        "AND window_start = TIMESTAMP '2026-11-27 17:00:00'"
    ).fetchone() == (6,)
    assert con.execute(
        "SELECT rides FROM station_minute_counts_v2 WHERE station_id = 'S7' "
        "AND window_start = TIMESTAMP '2026-11-27 17:00:00'"
    ).fetchone() == (7,)


def test_which_key_puts_s7_first_from_17_00(con: duckdb.DuckDBPyConnection) -> None:
    # 5 minutes x 21 = 105 events; S7 5 x 7 = 35 = 33.3 percent; the others 5 x 2 = 10 = 9.5
    assert sp.run(con, "which_key", from_time=FROM, to_time=TO) == [
        ("S7", 35, 33.3),
        ("S1", 10, 9.5),
        ("S2", 10, 9.5),
    ]


def test_which_key_shows_no_key_standing_out_before_17_00(con: duckdb.DuckDBPyConnection) -> None:
    # 5 minutes x 16 = 80 events; every station 5 x 2 = 10 = 12.5 percent; ties by station id
    assert sp.run(con, "which_key", from_time=T(2026, 11, 27, 16, 55), to_time=FROM) == [
        ("S1", 10, 12.5),
        ("S2", 10, 12.5),
        ("S3", 10, 12.5),
    ]


def test_compare_returns_no_row_for_a_correct_new_table(con: duckdb.DuckDBPyConnection) -> None:
    assert compare(con) == []


def test_compare_finds_a_resent_event_as_one_too_high(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(
        "UPDATE station_minute_counts_v2 SET rides = rides + 1 "
        "WHERE station_id = 'S3' AND window_start = TIMESTAMP '2026-11-27 17:02:00'"
    )
    assert compare(con) == [("S3", T(2026, 11, 27, 17, 2), 2, 3)]


def test_compare_finds_a_dropped_late_event_as_one_too_low(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(
        "UPDATE station_minute_counts_v2 SET rides = rides - 1 "
        "WHERE station_id = 'S7' AND window_start = TIMESTAMP '2026-11-27 17:03:00'"
    )
    assert compare(con) == [("S7", T(2026, 11, 27, 17, 3), 7, 6)]


def test_compare_finds_a_missing_station_minute(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(
        "DELETE FROM station_minute_counts_v2 "
        "WHERE station_id = 'S2' AND window_start = TIMESTAMP '2026-11-27 17:01:00'"
    )
    assert compare(con) == [("S2", T(2026, 11, 27, 17, 1), 2, None)]


def test_compare_finds_an_extra_station_minute(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(
        "INSERT INTO station_minute_counts_v2 VALUES ('S9', TIMESTAMP '2026-11-27 17:02:00', 1)"
    )
    assert compare(con) == [("S9", T(2026, 11, 27, 17, 2), None, 1)]


def test_compare_leaves_out_a_minute_the_new_job_has_not_finished(
    con: duckdb.DuckDBPyConnection,
) -> None:
    con.execute(
        "DELETE FROM station_minute_counts_v2 WHERE window_start = TIMESTAMP '2026-11-27 17:04:00'"
    )
    assert len(compare(con)) == 8  # 8 stations missing at 17:04
    assert compare(con, to=FROM + timedelta(minutes=4)) == []  # $to_time = 17:04 leaves it out


def test_the_view_before_the_switch_reads_the_live_table_only(
    con: duckdb.DuckDBPyConnection,
) -> None:
    assert view(con) == con.execute("SELECT * FROM station_minute_counts ORDER BY ALL").fetchall()
    assert len(view(con)) == 64


def test_the_switch_takes_16_59_from_live_and_17_00_on_from_new(
    con: duckdb.DuckDBPyConnection,
) -> None:
    before = con.execute("DESCRIBE station_counts").fetchall()
    sp.run(con, "switch")
    rows = view(con)
    assert len(rows) == 80  # 5 minutes from live x 8 + 5 minutes from new x 8
    assert len({(r[0], r[1]) for r in rows}) == 80  # one row per station and minute (no overlap)
    assert min(r[1] for r in rows) == T(2026, 11, 27, 16, 55)
    assert max(r[1] for r in rows) == T(2026, 11, 27, 17, 4)
    live = {(s, w): n for s, w, n in con.execute("SELECT * FROM station_minute_counts").fetchall()}
    new = {
        (s, w): n for s, w, n in con.execute("SELECT * FROM station_minute_counts_v2").fetchall()
    }
    for station, minute, rides in rows:
        source = live if minute < FROM else new
        assert rides == source[(station, minute)]
    assert [r for r in rows if r[:2] == ("S7", FROM)] == [("S7", FROM, 7)]  # not the live 6
    assert [r[2] for r in rows if r[1] == T(2026, 11, 27, 16, 59)] == [2] * 8  # still live's
    assert con.execute("DESCRIBE station_counts").fetchall() == before  # names, order, types


def test_the_switch_run_twice_gives_the_same_rows(con: duckdb.DuckDBPyConnection) -> None:
    sp.run(con, "switch")
    once = view(con)
    sp.run(con, "switch")
    assert view(con) == once


def test_the_sheet_arithmetic_with_hand_typed_values() -> None:
    load = sp.hot_load(hot=800, total=2400, subtasks=8)
    assert load == 1000  # 800 + 1,600 / 8
    assert sp.capacity(2400, load) == 1200  # 2,400 x 500 / 1,000
    assert 2400 - sp.capacity(2400, load) == 1200  # the backlog grows 1,200 a second
    assert 1200 * 1200 == 1_440_000  # backlog at 17:20, 1,200 s after 17:00
    assert sp.seconds(1_440_000, 2400) == 600  # the first 10 minutes read, so 17:09 is the newest
    # readings: the hot subtask takes 500 a second; each other one takes 200 x 1,200 / 2,400
    assert (sp.rest_load(hot=800, total=2400, subtasks=8) * 1200 / 2400) == 100
    assert 100 / 500 * 1000 == 200  # busy ms a second of each other subtask
    assert (1000 + 7 * 200) / 8 == 300
    assert sp.capacity(2400, sp.hot_load(800, 2400, 16)) == pytest.approx(1333.3, abs=0.05)
    assert sp.capacity(2400, 800) == 1500  # no number of subtasks gets past S7 alone
    # wait it out: the event ends at 18:00, input returns to 2,000
    queued = 1200 * 3600
    assert queued == 4_320_000
    assert sp.seconds(queued, 1200) == 3600
    assert 2000 * 3600 == 7_200_000
    assert sp.seconds(7_200_000, 4000 - 2000) == 3600
    assert T(2026, 11, 27, 18, 0) + timedelta(seconds=7200) == T(2026, 11, 27, 20, 0)
    # split the key: first step takes 800 / 8 + 200 = 300 of 500; reads 4,000
    assert sp.hot_load(hot=800, total=2400, subtasks=8, split=True) == 300
    assert sp.capacity(2400, 300) == 4000
    backlog = 600 * 2000 + 1200 * 2400  # 16:50 to 17:00, then 17:00 to 17:20
    assert backlog == 4_080_000
    catch = sp.seconds(backlog, 4000 - 2400)
    assert catch == 2550  # 42 min 30 s
    assert T(2026, 11, 27, 17, 20) + timedelta(seconds=catch) == T(2026, 11, 27, 18, 2, 30)
    assert 64 / 60 < 800  # the second step gets 64 rows a minute for S7, not 800 a second
    # practice 2: capacity 8 x 500 = 4,000 against 4,800 a second
    assert 8 * 500 == 4000
    assert 4800 - 4000 == 800


def test_rerun_writes_the_same_committed_bytes() -> None:
    out = capture_i3.capture()
    assert out == capture_i3.capture()
    assert (DATA / "incident.json").read_bytes() == capture_i3.dump(out).encode()
    assert out["engine"] == "DuckDB v2.0.1"
    assert out["rows"] == {
        "ride_events": 185,
        "station_minute_counts": 64,
        "station_minute_counts_v2": 40,
        "station_counts_after": 80,
    }
