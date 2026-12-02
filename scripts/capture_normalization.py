"""M1: seed the bike-share app schema, run the sheet's failures and the dim_station load, capture.

`uv run python scripts/capture_normalization.py` writes sql/modeling/normalization/002_seed.sql and
data/modeling/normalization/captured/capture.json. `--mutate` joins the flat query by station name
and writes to results/m1-m3/mutant-normalization.json instead. Needs Docker.
"""

import random
import sys
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any, LiteralString, cast

from sdde import pgcapture as pg

ROOT = pg.ROOT
SQL = ROOT / "sql" / "modeling" / "normalization"
OUT = ROOT / "data" / "modeling" / "normalization" / "captured" / "capture.json"
STATIONS = [
    "Harbor Gate", "Mill Square", "North Library", "Orchard Road", "Central Depot",
    "Mill Square", "East Market", "Hill Crossing", "Lakeside Park", "West Bridge",
    "Tanner Yard", "Quarry Lane",
]  # fmt: skip
SOURCE_TABLES = ["plans", "zones", "stations", "members", "bikes", "rides"]


def build_rows() -> dict[str, list[dict[str, Any]]]:
    rng = random.Random(20261127)
    plans = [
        {"plan_id": i, "name": n, "monthly_fee": Decimal(f)}
        for i, n, f in [("P-CAS", "Casual", "0.00"), ("P-MON", "Monthly", "9.00"),
                        ("P-PLUS", "Plus", "15.00")]
    ]  # fmt: skip
    zones = [
        {"zone_id": f"Z-{i}", "name": n}
        for i, n in enumerate(["Harbour", "Old town", "Hillside"], 1)
    ]
    stations = [
        {"station_id": f"ST-{i:02d}", "name": n, "zone_id": f"Z-{(i - 1) // 4 + 1}"}
        for i, n in enumerate(STATIONS, 1)
    ]
    members = [
        {
            "member_id": f"M-{i:03d}",
            "email": f"m{i:03d}@riders.example",
            "name": f"Rider {i:03d}",
            "plan_id": rng.choice(plans)["plan_id"],
        }
        for i in range(1, 41)
    ]
    bikes = [
        {"bike_id": f"BK-{i:03d}", "bike_type": rng.choice(["classic", "electric"])}
        for i in range(1, 26)
    ]
    rides: list[dict[str, Any]] = []
    for i in range(1, 221):
        start = 11 if i <= 2 else (i - 3) % 10 + 1
        began = datetime(2026, 9, 1, 7) + timedelta(hours=3 * i, minutes=rng.randrange(60))
        done = i != 220
        # M-039 rides once (R-0003) and M-040 never; the rest cycle M-001..M-038.
        member = 39 if i == 3 else (i - 1) % 38 + 1
        rides.append(
            {
                "ride_id": f"R-{i:04d}",
                "member_id": f"M-{member:03d}",
                "bike_id": rng.choice(bikes)["bike_id"],
                "start_station_id": f"ST-{start:02d}",
                "end_station_id": f"ST-{rng.randrange(1, 11):02d}" if done else None,
                "started_at": began,
                "ended_at": began + timedelta(minutes=rng.randrange(5, 40)) if done else None,
                "fare": Decimal("1.00") + start * Decimal("0.25") if done else None,
            }
        )
    return {
        "plans": plans,
        "zones": zones,
        "stations": stations,
        "members": members,
        "bikes": bikes,
        "rides": rides,
    }


def _sheet(conn: pg.Conn) -> dict[str, Any]:
    return {
        t: pg.query(conn, f"SELECT * FROM normalization.{t} ORDER BY 1")
        for t in [*SOURCE_TABLES, "ride_sheet"]
    }


def _load(conn: pg.Conn, load: dict[str, str], crash: bool = False) -> None:
    with conn.transaction():
        conn.execute(cast("LiteralString", load["upsert"]))
        if crash:
            raise pg.Crash
        conn.execute(cast("LiteralString", load["retire"]))


def _copy(conn: pg.Conn, load: dict[str, str]) -> dict[str, Any]:
    checks = ("missing_or_extra", "dead_in_source", "stale")
    return {
        "rows": pg.query(conn, load["rows"]),
        "checks": {c: pg.query(conn, load[c]) for c in checks},
    }


def _walk(conn: pg.Conn) -> dict[str, Any]:
    load = pg.steps(SQL / "004_dim_station.sql")
    walk: dict[str, Any] = {}
    conn.execute(cast("LiteralString", load["create"]))
    _load(conn, load)
    walk["first_run"] = _copy(conn, load)
    _load(conn, load)
    walk["rerun"] = _copy(conn, load)
    # The rest changes the source, so it all rolls back.
    with conn.transaction(force_rollback=True):
        walk["conflicting_duplicate"] = pg.run(
            conn, "INSERT INTO normalization.stations VALUES ('ST-01', 'Other name', 'Z-2')"
        )
        conn.execute(
            "UPDATE normalization.stations SET name = 'Harbour Gate' WHERE station_id = 'ST-01'"
        )
        pg.crashes(lambda: _load(conn, load, crash=True))
        walk["crash"] = {"rows": pg.query(conn, load["rows"])}
        _load(conn, load)
        walk["crash_rerun"] = _copy(conn, load)
        conn.execute("DELETE FROM normalization.stations WHERE station_id = 'ST-12'")
        _load(conn, load)
        walk["source_delete"] = _copy(conn, load)
        conn.execute("INSERT INTO normalization.stations VALUES ('ST-12', 'Hill Top', 'Z-1')")
        _load(conn, load)
        walk["added_again"] = _copy(conn, load)
    return walk


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    pg.script(conn, SQL / "001_source_3nf.sql")
    conn.execute("SET search_path TO normalization")
    pg.script(conn, SQL / "002_seed.sql")
    sheet = pg.steps(SQL / "003_ride_sheet.sql")
    count = "SELECT count(*) FROM normalization.ride_sheet"
    once: dict[str, Any] = {}
    conn.execute(cast("LiteralString", sheet["create"]))
    # A failing insert (one email too few to satisfy NOT NULL) leaves the sheet empty.
    with conn.transaction(force_rollback=True):
        once["failed_insert"] = pg.run(
            conn, sheet["build"].replace("m.email", "nullif(m.member_id, 'M-001')")
        )
        once["rows_after_failed"] = pg.query(conn, count)[0][0]
    conn.execute(cast("LiteralString", sheet["build"]))
    once["second_insert"] = pg.run(conn, sheet["build"])
    once["rows_after_second"] = pg.query(conn, count)[0][0]
    walk = _walk(conn)

    before = _sheet(conn)
    queries: dict[str, Any] = {}
    for path in sorted((SQL / "queries").glob("*.sql")):
        named = pg.steps(path)
        with conn.transaction(force_rollback=True):
            results = {k: pg.run(conn, v) for k, v in named.items()}
        key = path.stem.removeprefix("q_")
        if key.startswith("revenue_by_zone") or key == "planted":
            queries |= results
        else:
            queries[key] = results
    if mutate:  # the flat query joined by label must make the comparison fail
        queries["revenue_flat"] = queries["name_join"]
    return {
        "row_counts": {t: len(rows) for t, rows in before.items()},
        "sheet_build": once,
        "load_walk": walk,
        "queries": queries,
        "baseline": {"before": before, "after": _sheet(conn)},
    }


def main() -> int:
    (SQL / "002_seed.sql").write_text(
        pg.inserts("normalization", build_rows(), "scripts/capture_normalization.py"),
        encoding="utf-8",
        newline="\n",
    )
    if "--mutate" in sys.argv:
        return pg.server(
            lambda c: capture(c, True), ROOT / "results" / "m1-m3" / "mutant-normalization.json"
        )
    return pg.server(capture, OUT)


if __name__ == "__main__":
    sys.exit(main())
