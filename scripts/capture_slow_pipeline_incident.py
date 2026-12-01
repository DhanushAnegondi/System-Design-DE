"""I3 slow pipeline incident: a DuckDB run on our seed for the three printed SQL blocks.

`uv run python scripts/capture_slow_pipeline_incident.py`. No Docker, no randomness, no wall clock.
Writes data/slow-pipeline-incident/incident.json. Flink is not run; its behaviour is on the cards.
"""

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb

from sdde import slow_pipeline as sp

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "slow-pipeline-incident" / "incident.json"
Row = dict[str, Any]
FROM, TO = datetime(2026, 11, 27, 17, 0), datetime(2026, 11, 27, 17, 5)


def dump(value: Any) -> str:
    return json.dumps(value, indent=1, default=str) + "\n"  # str: times


def rows(con: duckdb.DuckDBPyConnection, sql: str) -> list[Row]:
    cursor = con.execute(sql)
    assert cursor.description is not None
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def compare_cases() -> Row:
    """Query 2 on a correct new table, then on one table per fault, each from the seed."""
    faults = {
        "correct": None,
        "resent_event_counted_twice": "UPDATE station_minute_counts_v2 SET rides = rides + 1 "
        "WHERE station_id = 'S3' AND window_start = TIMESTAMP '2026-11-27 17:02:00'",
        "late_event_dropped": "UPDATE station_minute_counts_v2 SET rides = rides - 1 "
        "WHERE station_id = 'S7' AND window_start = TIMESTAMP '2026-11-27 17:03:00'",
        "missing_station_minute": "DELETE FROM station_minute_counts_v2 "
        "WHERE station_id = 'S2' AND window_start = TIMESTAMP '2026-11-27 17:01:00'",
        "extra_station_minute": "INSERT INTO station_minute_counts_v2 "
        "VALUES ('S9', TIMESTAMP '2026-11-27 17:02:00', 1)",
    }
    out: Row = {}
    for name, fault in faults.items():
        con = sp.seeded()
        if fault:
            con.execute(fault)
        found = sp.run(con, "compare", from_time=FROM, to_time=TO)
        out[name] = [
            dict(zip(("station_id", "window_start", "expected", "got"), r, strict=True))
            for r in found
        ]
    return out


def capture() -> Row:
    con = sp.seeded()
    version = con.execute("SELECT version()").fetchone()
    assert version is not None
    view = "SELECT * FROM station_counts ORDER BY ALL"
    before = con.execute(view).fetchall()
    shape_before = con.execute("DESCRIBE station_counts").fetchall()
    sp.run(con, "switch")
    after = con.execute(view).fetchall()
    once = after
    sp.run(con, "switch")
    keys = {(r[0], r[1]) for r in after}
    seven = {r[1]: r[2] for r in after if r[0] == "S7"}
    load = sp.hot_load(800, 2400, 8)
    rate = sp.capacity(2400, load)
    skewed_backlog = 1200 * 3600  # 17:00 to 18:00 at 1,200 a second
    split_backlog = 600 * 2000 + 1200 * 2400  # from 16:50 to 17:20
    out = {
        "kind": "duckdb run",
        "engine": f"DuckDB {version[0]}",
        "sql": {
            name: (sp.SQL / f"{name}.sql").read_text("utf-8")
            for name in ("which_key", "compare", "switch")
        },
        "rows": {
            "ride_events": rows(con, "SELECT count(*) AS n FROM ride_events")[0]["n"],
            "station_minute_counts": rows(con, "SELECT count(*) AS n FROM station_minute_counts")[
                0
            ]["n"],
            "station_minute_counts_v2": rows(
                con, "SELECT count(*) AS n FROM station_minute_counts_v2"
            )[0]["n"],
            "station_counts_after": len(after),
        },
        "which_key_17_00_to_17_05": [
            dict(zip(("station_id", "rides", "percent"), r, strict=True))
            for r in sp.run(con, "which_key", from_time=FROM, to_time=TO)
        ],
        "which_key_16_55_to_17_00": [
            dict(zip(("station_id", "rides", "percent"), r, strict=True))
            for r in sp.run(
                con, "which_key", from_time=datetime(2026, 11, 27, 16, 55), to_time=FROM
            )
        ],
        "compare": compare_cases(),
        "switch": {
            "view_rows_before": len(before),
            "view_rows_after": len(after),
            "one_row_per_station_minute": len(keys) == len(after),
            "same_columns": con.execute("DESCRIBE station_counts").fetchall() == shape_before,
            "s7_from_17_00": {str(k): v for k, v in seven.items() if k >= FROM},
            "live_table_s7_at_17_00": rows(
                con,
                "SELECT rides FROM station_minute_counts WHERE station_id = 'S7' "
                "AND window_start = TIMESTAMP '2026-11-27 17:00:00'",
            )[0]["rides"],
            "second_run_same_rows": con.execute(view).fetchall() == once,
        },
        "arithmetic": {
            "hot_subtask_load": load,
            "read_rate": rate,
            "backlog_growth_per_s": 2400 - rate,
            "backlog_at_17_20": 1200 * (2400 - rate),
            "read_so_far_s": sp.seconds(1200 * (2400 - rate), 2400),
            "other_subtask_taking": sp.rest_load(800, 2400, 8) * rate / 2400,
            "other_subtask_busy_ms": sp.rest_load(800, 2400, 8) * rate / 2400 / 500 * 1000,
            "average_busy_ms": (1000 + 7 * 200) / 8,
            "read_rate_16_subtasks": round(sp.capacity(2400, sp.hot_load(800, 2400, 16)), 1),
            "read_rate_limit": sp.capacity(2400, 800),
            "wait_it_out": {
                "queued_at_18_00": skewed_backlog,
                "skewed_clear_s": sp.seconds(skewed_backlog, rate),
                "newer_waiting": 2000 * 3600,
                "drain_s": sp.seconds(2000 * 3600, 4000 - 2000),
                "current_at": str(datetime(2026, 11, 27, 18, 0) + timedelta(seconds=7200)),
            },
            "split_key": {
                "first_step_load": sp.hot_load(800, 2400, 8, split=True),
                "read_rate": sp.capacity(2400, sp.hot_load(800, 2400, 8, split=True)),
                "backlog_from_16_50": split_backlog,
                "catch_up_s": sp.seconds(split_backlog, 4000 - 2400),
                "current_at": str(
                    datetime(2026, 11, 27, 17, 20)
                    + timedelta(seconds=sp.seconds(split_backlog, 4000 - 2400))
                ),
                "partials_per_minute_for_s7": 64,
            },
            "practice_2_growth_per_s": 4800 - 8 * 500,
        },
    }
    return json.loads(dump(out))  # the same plain values a reader of the file gets


def main() -> int:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(dump(capture()), encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
