"""M4: load the station dimension on PostgreSQL 16 and capture what happened.

`uv run python scripts/capture_scd.py` writes sql/modeling/scd/002_seed.sql (fixed rule) and
data/modeling/scd/captured/capture.json. `--mutate` drops the source-version comparison and writes
results/batch4/mutant-scd.json instead. Needs Docker.
"""

import sys
import time
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta
from typing import Any, LiteralString, cast

from sdde import pgcapture as pg
from sdde import scd

ROOT = pg.ROOT
SQL = scd.SQL
OUT = ROOT / "data" / "modeling" / "scd" / "captured" / "capture.json"
STALE = "WHEN t.source_version < t.stored_version THEN 'stale'"
Q = pg.steps(SQL / "queries" / "q_station.sql")
REGROUP = pg.steps(SQL / "queries" / "q_regroup.sql")
ZONES = ["Harbor", "Old Town", "Hillside"]
load = scd.LOAD


def at(day: str) -> datetime:
    return datetime.fromisoformat(day).replace(tzinfo=UTC)


def change(
    station: str,
    version: int,
    day: str,
    name: str = "Quay",
    capacity: int = 12,
    zone: str = "Harbor",
    depot: str = "Quay depot",
    opened: str = "2026-06-01",
    op: str = "upsert",
) -> scd.Input:
    return {
        "station_id": station,
        "source_version": version,
        "effective_at": at(day),
        "op": op,
        "station_name": name,
        "capacity": capacity,
        "zone_name": zone,
        "depot_name": depot,
        "opened_on": date.fromisoformat(opened),
    }


def seed_rows() -> dict[str, list[dict[str, Any]]]:
    """Three batches of 20 station changes and 200 rides; tests/test_modeling_scd.py states it."""
    changes: list[dict[str, Any]] = []
    for version, day in ((1, "2026-06-01"), (2, "2026-07-01"), (3, "2026-08-01")):
        for n in range(1, 21):
            name, capacity, zone, depot = f"Station {n:02d}", 20, ZONES[(n - 1) % 3], "Quay depot"
            if version >= 2:
                capacity, name = (24, name) if n <= 10 else (capacity, f"{name} B")
            if version == 3:
                zone, depot = ("Riverside", depot) if n <= 5 else (zone, "Hill depot")
            item = change(f"ST-{n:02d}", version, day, name, capacity, zone, depot)
            changes.append({"batch_id": f"seed-{version}"} | item)
    first = datetime(2026, 6, 2, 12, tzinfo=UTC)
    rides = [
        {
            "ride_id": f"R-{i:03d}",
            "station_id": f"ST-{i % 20 + 1:02d}",
            "started_at": first + timedelta(days=(i * 7) % 90),
        }
        for i in range(200)
    ]
    return {"seed_change": changes, "stg_ride": rides}


def seed_sql() -> str:
    rows = {
        table: [
            {k: v.isoformat() if isinstance(v, datetime) else v for k, v in r.items()}
            for r in records
        ]
        for table, records in seed_rows().items()
    }
    return pg.inserts("scd", rows, "scripts/capture_scd.py")


def station(conn: pg.Conn, key: str) -> list[list[Any]]:
    return pg.query(conn, Q["rows"], (key,))


def ride(conn: pg.Conn, ride_id: str, station_id: str, when: str) -> None:
    conn.execute("INSERT INTO scd.stg_ride VALUES (%s, %s, %s)", (ride_id, station_id, at(when)))


def send(conn: pg.Conn, batch_id: str, *inputs: scd.Input, **options: Any) -> str:
    """Load one batch and return the outcome of its only or first input."""
    result = scd.dim_load(conn, batch_id, list(inputs), load=load, **options)
    return result["outcomes"][0][2] if result["outcomes"] else result["status"]


def snapshot(conn: pg.Conn) -> list[Any]:
    return [
        pg.query(conn, f"SELECT t::text FROM scd.{table} AS t ORDER BY 1")
        for table in ("dim_station", "station_state", "load_outcome", "held_input")
    ]


def practice(conn: pg.Conn) -> dict[str, Any]:
    """The claim sheet's practice, then its five rides."""
    versions = {
        1: change("S1", 1, "2026-06-01", "Pier 1", 20, "Harbor"),
        2: change("S1", 2, "2026-07-10", "Pier 1", 20, "Old Town"),
        3: change("S1", 3, "2026-07-15", "Pier One", 20, "Old Town"),
        4: change("S1", 4, "2026-07-20", "Pier One", 24, "Old Town"),
    }
    outcomes = {f"v{n}": send(conn, f"p-v{n}", item) for n, item in versions.items()}
    outcomes["resend_v2"] = send(conn, "p-again-v2", versions[2])
    outcomes["resend_v4"] = send(conn, "p-again-v4", versions[4])
    times = (
        "2026-07-08 09:00:00",
        "2026-07-09 23:59:59",
        "2026-07-10 00:00:00",
        "2026-07-12 09:00:00",
        "2026-07-21 09:00:00",
    )
    ids = [f"P-{n}" for n in range(1, 6)]
    for ride_id, when in zip(ids, times, strict=True):
        ride(conn, ride_id, "S1", when)
    keys = [[r[0], r[1]] for r in scd.keys_per_ride(conn, ids)]
    return {
        "outcomes": outcomes,
        "rows": station(conn, "S1"),
        "keys_per_ride": keys,
        "ride_load": scd.ride_load(conn, ids),
        "rides": pg.query(conn, REGROUP["rides"]),
        "by_zone_at_ride": pg.query(conn, REGROUP["type2_at_ride_time"]),
        "by_current_zone": pg.query(conn, REGROUP["by_current_zone"]),
        "boundary_ride_versions": pg.query(conn, Q["boundary"]),
    }


def regroup(conn: pg.Conn) -> tuple[dict[str, Any], dict[str, Any]]:
    for step in ("type1_table", "type1_change", "type3_table", "type3_change"):
        pg.query(conn, REGROUP[step])
    types = ("type1_overwrite", "type2_at_ride_time", "type3_current", "type3_previous")
    layouts = ("current", "history", "versioned_with_current")
    return (
        {name: pg.query(conn, REGROUP[name]) for name in types},
        {name: pg.query(conn, REGROUP[f"layout_{name}"]) for name in layouts},
    )


def depot(conn: pg.Conn) -> dict[str, Any]:
    def pairs() -> list[list[Any]]:
        return [[r[0], r[5], r[6]] for r in station(conn, "P1")]

    send(conn, "depot-1", change("P1", 1, "2026-06-01", depot="Depot A"))
    send(conn, "depot-2", change("P1", 2, "2026-07-01", depot="Depot B"))
    out = {"a_to_b": pairs()}
    send(conn, "depot-3", change("P1", 3, "2026-07-10", capacity=14, depot="Depot B"))
    out["capacity_only"] = pairs()
    send(conn, "depot-4", change("P1", 4, "2026-07-20", capacity=14, depot="Depot C"))
    out["b_to_c"] = pairs()
    return out


def conflict(conn: pg.Conn) -> dict[str, Any]:
    send(conn, "conflict-1", change("C1", 1, "2026-06-01"))
    outcome = send(conn, "conflict-2", change("C1", 1, "2026-06-01", capacity=14))
    return {"outcome": outcome, "rows": station(conn, "C1")}


def resends(conn: pg.Conn) -> tuple[dict[str, Any], dict[str, Any]]:
    item = change("R1", 1, "2026-06-01")
    pg.crashes(lambda: send(conn, "reply-1", item, fail="after_commit"))  # the reply is lost
    before = snapshot(conn)
    lost = {
        "retry": scd.dim_load(conn, "reply-1", [item], load=load),
        "unchanged": snapshot(conn) == before,
        "rows_before": len(before[0]),
    }
    other = change("R1", 2, "2026-07-01", capacity=14)
    twin = change("R1", 3, "2026-07-02", capacity=16)
    rules = {
        "same_id_other_content": scd.dim_load(conn, "reply-1", [other])["status"],
        "two_inputs_one_station": scd.dim_load(conn, "reply-2", [other, twin])["status"],
        "unchanged": snapshot(conn) == before,
    }
    return lost, rules


def late(conn: pg.Conn) -> dict[str, Any]:
    def stored(key: str) -> dict[str, Any]:
        return {
            "source_version": pg.query(conn, Q["version"], (key,))[0][0],
            "rows": station(conn, key),
        }

    send(conn, "late-1", change("L1", 1, "2026-06-01"))
    send(conn, "late-2", change("L1", 2, "2026-07-10", zone="Old Town"))
    outcome = send(conn, "late-3", change("L1", 3, "2026-07-10", zone="Hillside"))
    by_time = {"outcome": outcome, "held": pg.query(conn, Q["held"], ("L1",))} | stored("L1")

    send(conn, "late-4", change("L2", 1, "2026-06-01", name="Lock"))
    ride(conn, "L2-ride", "L2", "2026-07-10 00:00:00")  # starts exactly at the change time
    loaded = [[r[0], r[1]] for r in scd.keys_per_ride(conn, ["L2-ride"])]
    scd.ride_load(conn, ["L2-ride"])
    refused = send(conn, "late-5", change("L2", 2, "2026-07-10", name="Lock", zone="Old Town"))
    by_ride: dict[str, Any] = {"ride_loaded": loaded, "versioning_change": refused} | stored("L2")
    by_ride["name_change"] = send(conn, "late-6", change("L2", 2, "2026-07-10", name="Lock Gate"))
    by_ride["rows_after_name"] = station(conn, "L2")
    return {"effective_time": by_time, "loaded_ride": by_ride}


def delete(conn: pg.Conn) -> dict[str, Any]:
    first = send(conn, "delete-1", change("D1", 1, "2026-06-01"))
    assert first == "applied"
    outcomes = [
        send(conn, "delete-2", change("D1", 3, "2026-07-05", op="delete")),
        send(conn, "delete-3", change("D1", 2, "2026-07-02", capacity=14)),
    ]
    ride(conn, "D1-ride", "D1", "2026-07-06 09:00:00")
    return {
        "outcomes": outcomes,
        "rows": station(conn, "D1"),
        "ride_after_delete": scd.ride_load(conn, ["D1-ride"]),
    }


def crash(conn: pg.Conn) -> dict[str, Any]:
    send(conn, "crash-1", change("X1", 1, "2026-06-01", "Mill", 16))
    item = change("X1", 2, "2026-07-10", "Mill", 16, "Old Town")
    loader = pg.session()
    loader.execute("SET TIME ZONE 'UTC'")
    pg.crashes(lambda: send(loader, "crash-2", item, fail="after_merge"))
    with pg.session() as other:
        other.execute("SET TIME ZONE 'UTC'")
        out = {
            "seen_after_crash": station(other, "X1"),
            "seen_source_version": pg.query(other, Q["version"], ("X1",))[0][0],
            "batch_recorded": pg.query(
                other, "SELECT count(*) FROM scd.load_batch WHERE batch_id = 'crash-2'"
            )[0][0],
        }
    return out | {"rerun": send(conn, "crash-2", item), "rows_after_rerun": station(conn, "X1")}


def fixed(conn: pg.Conn) -> dict[str, Any]:
    send(conn, "fixed-1", change("F1", 1, "2026-06-01", "North Dock"))
    item = change("F1", 2, "2026-07-01", "North Dock 2", opened="2026-05-01")
    return {
        "outcome": send(conn, "fixed-2", item),
        "rows": station(conn, "F1"),
        "held": pg.query(conn, Q["held"], ("F1",)),
    }


def constraints(conn: pg.Conn) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for name in ("second_current", "overlap"):
        raised = pg.run(conn, Q[name])
        out[name] = {k: raised.get(k) for k in ("sqlstate", "constraint")}
    out["gaps"] = pg.query(conn, Q["gaps"])
    out["rows_checked"] = pg.query(conn, "SELECT count(*) FROM scd.dim_station")[0][0]
    with conn.transaction(force_rollback=True):
        pg.query(conn, Q["plant_gap"])
        out["planted_gap"] = pg.query(conn, Q["gaps"])
    return out


def ride_match(conn: pg.Conn) -> dict[str, Any]:
    ride(conn, "U-ride", "NOPE", "2026-07-01 09:00:00")
    out: dict[str, Any] = {"unmatched": scd.ride_load(conn, ["U-ride"])}
    # A malformed copy without constraints: B-two's station has two overlapping versions.
    ride(conn, "A-none", "M1", "2026-05-01 09:00:00")
    ride(conn, "B-two", "M1", "2026-07-01 09:00:00")
    conn.execute("CREATE TEMPORARY TABLE overlap_dim (LIKE scd.dim_station)")
    for key, start in ((901, "2026-06-01"), (902, "2026-06-15")):
        conn.execute(
            "INSERT INTO overlap_dim VALUES (%s, 'M1', '2026-06-01', 'x', 1, 'x', 'x', NULL, %s, "
            "'infinity', true, true)",
            (key, at(start)),
        )
    ids = ["A-none", "B-two"]
    inner = (
        "SELECT count(*) FROM scd.stg_ride AS r INNER JOIN overlap_dim AS d "
        "ON r.station_id = d.station_id AND d.valid_from <= r.started_at "
        "AND r.started_at < d.valid_to WHERE r.ride_id = ANY(%s)"
    )
    bad: dict[str, Any] = {
        "keys_per_ride": [[r[0], r[1]] for r in scd.keys_per_ride(conn, ids, "overlap_dim")],
        "inner_join_rows": pg.query(conn, inner, (ids,))[0][0],
        "staged_rides": len(ids),
    }
    try:
        scd.ride_load(conn, ids, table="overlap_dim")
        bad["load"] = "accepted"
    except scd.MultipleMatches:
        bad["load"] = "multiple_matches"
    bad["facts_written"] = pg.query(
        conn, "SELECT count(*) FROM scd.fct_ride WHERE ride_id = ANY(%s)", (ids,)
    )[0][0]
    return out | {"malformed": bad}


def waits_on(watch: pg.Conn, pid: int, other: Future[Any]) -> list[Any]:
    """What backend `pid` is waiting on; anything but a lock wait is an error."""
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if other.done():
            other.result()
            break
        row = pg.query(
            watch,
            "SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = %s",
            (pid,),
        )
        if row and row[0] == ["Lock", "advisory"]:
            return row[0]
        time.sleep(0.05)
    raise RuntimeError("the second load never waited on the shared lock")


def race(conn: pg.Conn, key: str, dimension_first: bool) -> dict[str, Any]:
    """One load holds the shared lock mid-transaction while the other starts."""
    send(conn, f"{key}-1", change(key, 1, "2026-06-01"))
    ride(conn, f"{key}-ride", key, "2026-07-12 09:00:00")
    move = change(key, 2, "2026-07-10", zone="Old Town")
    with pg.session() as second, ThreadPoolExecutor(max_workers=1) as pool:
        second.execute("SET TIME ZONE 'UTC'")
        started: dict[str, Any] = {}

        def other() -> Any:
            if dimension_first:
                return scd.ride_load(second, [f"{key}-ride"])
            return send(second, f"{key}-2", move)

        def pause() -> None:
            started["future"] = pool.submit(other)
            with pg.session() as watch:
                started["waited"] = waits_on(watch, second.info.backend_pid, started["future"])

        if dimension_first:
            first: Any = send(conn, f"{key}-2", move, pause=pause)
        else:
            first = scd.ride_load(conn, [f"{key}-ride"], pause=pause)
        returned = started["future"].result(timeout=20)
    zone = pg.query(
        conn,
        "SELECT d.zone_name FROM scd.fct_ride AS f INNER JOIN scd.dim_station AS d "
        "ON f.station_key = d.station_key WHERE f.ride_id = %s",
        (f"{key}-ride",),
    )[0][0]
    return {
        "waited_on": started["waited"],
        "dimension": first if dimension_first else returned,
        "ride_zone": zone,
    }


def seeded(conn: pg.Conn) -> dict[str, Any]:
    columns = list(change("x", 1, "2026-06-01"))
    for n in (1, 2, 3):
        rows = conn.execute(
            cast(
                "LiteralString",
                f"SELECT {', '.join(columns)} FROM scd.seed_change "
                "WHERE batch_id = %s ORDER BY station_id",
            ),
            (f"seed-{n}",),
        ).fetchall()
        scd.dim_load(conn, f"seed-{n}", [dict(zip(columns, r, strict=True)) for r in rows],
                     load=load)  # fmt: skip
    scd.ride_load(conn, [f"R-{i:03d}" for i in range(200)])
    return {name: pg.query(conn, Q[f"seeded_{name}"]) for name in ("outcomes", "versions", "rides")}


def capture(conn: pg.Conn) -> dict[str, Any]:
    pg.script(conn, SQL / "001_schema.sql")
    pg.script(conn, SQL / "002_seed.sql")
    out: dict[str, Any] = {
        "sql": {p.name: p.read_text(encoding="utf-8") for p in (SQL / "001_schema.sql",
                                                                 SQL / "003_load.sql")},
        "practice": practice(conn),
    }  # fmt: skip
    out["zone_types"], out["layouts"] = regroup(conn)
    out["constraints"] = constraints(conn)  # while S1 holds the practice rows
    out["depot"] = depot(conn)
    out["conflict"] = conflict(conn)
    out["lost_reply"], out["batch_rules"] = resends(conn)
    out["late"] = late(conn)
    out["delete"] = delete(conn)
    out["crash"] = crash(conn)
    out["fixed"] = fixed(conn)
    out["ride_match"] = ride_match(conn)
    out["lock"] = {
        "dimension_first": race(conn, "W1", True),
        "ride_first": race(conn, "W2", False),
    }
    out["seeded"] = seeded(conn)
    return out


def main() -> int:
    global load
    (SQL / "002_seed.sql").write_text(seed_sql(), encoding="utf-8", newline="\n")
    out = OUT
    if "--mutate" in sys.argv:
        assert STALE in load["decide"]
        load = load | {"decide": load["decide"].replace(STALE, "")}
        out = ROOT / "results" / "batch4" / "mutant-scd.json"
    return pg.server(capture, out)


if __name__ == "__main__":
    sys.exit(main())
