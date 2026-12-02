"""G2 duplicates in a gold table: a real run of DuckDB in process on our seed.

`uv run python scripts/capture_duplicates_in_gold_table.py`. No Docker, no randomness, no wall
clock. Writes data/duplicates-in-gold-table/incident.json.
"""

import json
from pathlib import Path
from typing import Any

import duckdb

from sdde import gold_duplicates as g

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "duplicates-in-gold-table" / "incident.json"
Row = dict[str, Any]


def dump(value: Any) -> str:
    return json.dumps(value, indent=1, default=str) + "\n"  # str: dates and times


def rows(con: duckdb.DuckDBPyConnection, sql: str) -> list[Row]:
    cursor = con.execute(sql)
    assert cursor.description is not None
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def state(con: duckdb.DuckDBPyConnection) -> Row:
    tables = ("silver_rides", "stations", "gold_rides")
    return {
        "rows": {t: rows(con, f"SELECT count(*) AS n FROM {t}")[0]["n"] for t in tables},
        "stations": rows(con, "SELECT * FROM stations ORDER BY ALL"),
        "r103": {
            "silver_rides": rows(con, "SELECT * FROM silver_rides WHERE ride_id = 'r103'"),
            "gold_rides": rows(con, "SELECT * FROM gold_rides WHERE ride_id = 'r103' ORDER BY ALL"),
        },
        "cents_per_day": rows(
            con,
            "SELECT ride_date, "
            "(SELECT sum(fare_cents) FROM silver_rides s WHERE s.ride_date = g.ride_date) "
            "AS silver, sum(fare_cents) AS gold FROM gold_rides g GROUP BY 1 ORDER BY 1",
        ),
        "first_look": [
            dict(zip(("step", "dup_key", "copies"), row, strict=True))
            for row in sorted(g.run(con, "first_look"))
        ],
    }


def capture() -> Row:
    con = g.seeded()
    version = con.execute("SELECT version()").fetchone()
    assert version is not None
    before = state(con)
    ids = "SELECT DISTINCT ride_id FROM gold_rides ORDER BY 1"
    ids_before = con.execute(ids).fetchall()
    # protocol step 4: fix the cause first, keeping a copy of the stale station row
    stale = "station_id = 's7' AND station_name = 'Harbour Quay'"
    saved = rows(con, f"SELECT * FROM stations WHERE {stale}")
    con.execute(f"DELETE FROM stations WHERE {stale}")
    tie = g.run(con, "tie_check")
    repair = g.repair(con)
    after = state(con)
    mismatched = rows(
        con,
        "SELECT count(*) AS n FROM gold_rides g LEFT JOIN silver_rides s USING (ride_id) "
        "WHERE s.ride_id IS NULL OR g.fare_cents <> s.fare_cents OR g.ride_date <> s.ride_date",
    )[0]["n"]
    out = {
        "kind": "duckdb run",
        "engine": f"DuckDB {version[0]}",
        "sql": {
            name: (g.SQL / f"{name}.sql").read_text("utf-8")
            for name in ("build", "first_look", "tie_check", "repair")
        },
        "before": before,
        "stale_station_row_saved": saved,
        "tie_check_rows": len(tie),
        "repair": repair,
        "after": after,
        "proof": {
            "ride_ids_unchanged": con.execute(ids).fetchall() == ids_before,
            "rows_differing_from_silver": mismatched,
        },
        "second_run": g.repair(con),
    }
    return json.loads(dump(out))  # the same plain values a reader of the file gets


def main() -> int:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(dump(capture()), encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
