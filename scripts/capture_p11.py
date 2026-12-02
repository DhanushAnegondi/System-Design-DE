"""P11 versioned view swap on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p11` (add `--mutate` to drop `new > highest_version`
from the publish and write results/batch10/mutant-p11.json). Needs Docker. Writes
data/patterns/p11/captured/capture.json. Steps s1 to s11 follow content/claims/p11.md.
"""

from concurrent.futures import ThreadPoolExecutor
from functools import partial
from typing import Any, LiteralString, cast

import psycopg

from sdde import pgcapture as pg
from sdde import viewswap as vs

OUT = pg.ROOT / "data" / "patterns" / "p11" / "captured" / "capture.json"
NEW_IS_HIGHEST = "\n  AND %(new)s > highest_version"
RATES = {"north": 25, "south": 15, "east": 18}


def state(conn: pg.Conn) -> dict[str, Any]:
    return {"view": vs.rows(conn, "view"), "release": vs.release(conn)}


def two_publishers(conn: pg.Conn, statement: str) -> dict[str, Any]:
    with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
        with a.transaction():
            params = {"expected": 1, "new": 4}
            first = a.execute(cast("LiteralString", statement), params).rowcount
            vs.rows(a, "replace_view", 4)
            second = pool.submit(vs.publish, b, 1, 5, statement, timeout="20s")
            pid = b.info.backend_pid
            waiting = pg.wait_until(
                lambda: [r for r in vs.rows(conn, "waiting", pid=pid) if r[0] == "Lock"], second
            )
        return {
            "waiting": waiting[0],
            "first_rows_changed": first,
            "second_rows_changed": second.result(timeout=30),
            "release": vs.release(conn),
        }


def blocked_swap(conn: pg.Conn, statement: str) -> dict[str, Any]:
    """Live 5. A reader's open transaction holds up the swap to 6, and then a new reader too."""
    out: dict[str, Any] = {}
    with pg.session() as reader, pg.session() as p, pg.session() as late:
        p.execute("SET statement_timeout = '60s'")
        with ThreadPoolExecutor(max_workers=1) as pool:
            with reader.transaction():
                vs.rows(reader, "view")
                out["with_timeout"] = {
                    "sqlstate": vs.sqlstate(
                        lambda: vs.publish(conn, 5, 6, statement, timeout="1s")
                    ),
                    "release": vs.release(conn),
                }
                done = pool.submit(vs.publish, p, 5, 6, statement, timeout="0")
                pid = p.info.backend_pid
                out["waiting_lock"] = pg.wait_until(
                    lambda: vs.rows(conn, "view_lock", pid=pid), done
                )[0]

                def read_late() -> None:
                    with late.transaction():
                        vs.rows(late, "lock_timeout", timeout="1s")
                        vs.rows(late, "view")

                out["new_reader"] = {"sqlstate": vs.sqlstate(read_late)}
            assert done.result(timeout=30) == 1, "the waiting swap did not finish"
    out["after_reader_commits"] = vs.release(conn)
    return out


def as_reader(conn: pg.Conn, reader: pg.Conn) -> dict[str, Any]:
    live = vs.release(conn)["live_version"]
    return {
        "live_version": live,
        "view": vs.rows(reader, "view"),
        "live_table": vs.sqlstate(lambda: vs.rows(reader, "rows", live)),
        "rates_v1": vs.sqlstate(lambda: vs.rows(reader, "rows", 1)),
    }


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    statement = vs.PUBLISH
    if mutate:
        assert NEW_IS_HIGHEST in statement
        statement = statement.replace(NEW_IS_HIGHEST, "")
    pg.script(conn, vs.SQL / "001_schema.sql")
    publish = partial(vs.publish, conn, statement=statement)
    out: dict[str, Any] = {}

    vs.build(conn, 2, RATES)
    out["s1"] = {"view": vs.rows(conn, "view"), "rates_v2": vs.rows(conn, "rows", 2)}
    before = vs.rows(conn, "rows", 1)
    out["s2"] = {"rows_changed": publish(1, 2), **state(conn)}
    out["s2"] |= {"rates_v1_before": before, "rates_v1_after": vs.rows(conn, "rows", 1)}

    with conn.transaction():
        vs.roll_back(conn, 2, 1)
        inside = vs.rows(conn, "view")
        raise psycopg.Rollback
    out["s3"] = {"inside": inside, **state(conn)}

    vs.build(conn, 3, {"north": 25, "south": 0})
    out["s4"] = {"problems": vs.problems(conn, 3), "rows_changed": publish(2, 3), **state(conn)}
    second = partial(vs.rows, conn, "add_rate", 3, zone="north", cents=30)
    out["s4"]["second_north"] = vs.sqlstate(second)

    vs.build(conn, 4, RATES)
    vs.build(conn, 5, RATES)
    back = {"rows_changed": vs.roll_back(conn, 2, 1), **state(conn)}
    retry = {"rows_changed": publish(1, 2), **state(conn)}
    out["s5"] = {"roll_back": back, "retry": retry}
    if retry["rows_changed"]:  # only the mutant: put version 1 back so the later steps run
        vs.roll_back(conn, 2, 1)

    out["s6"] = two_publishers(conn, statement)

    vs.rows(conn, "add_rate", 4, zone="west", cents=22)
    view_before = vs.rows(conn, "view")
    publish(4, 5)
    out["s7"] = {"view_before": view_before, "view_after": vs.rows(conn, "view")}
    out["s7"]["release"] = vs.release(conn)

    vs.build(conn, 6, RATES)
    out["s8"] = blocked_swap(conn, statement)

    vs.rows(conn, "spare_view")
    renamed = pg.run(conn, vs.Q["spare_renamed"])
    vs.rows(conn, "spare_appended")
    out["s9"] = {"renamed": renamed, "appended": pg.run(conn, vs.Q["spare_columns"])["columns"]}
    vs.rows(conn, "drop_spare")

    vs.build(conn, 7, RATES)
    with pg.session() as reader:
        vs.rows(reader, "as_reader")
        first = as_reader(conn, reader)
        publish(6, 7)
        out["s10"] = {"before": first, "after": as_reader(conn, reader)}

    out["s11"] = {
        "live": vs.sqlstate(lambda: vs.rows(conn, "drop_version", 7)),
        "old": vs.sqlstate(lambda: vs.rows(conn, "drop_version", 1)),
        "roll_back_to_dropped": vs.sqlstate(lambda: vs.roll_back(conn, 7, 1)),
        "release": vs.release(conn),
    }
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(vs.SQL.glob("*.sql"))}
    return {"sql": sql} | out | {"estimate": vs.estimate()}


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch10" / "mutant-p11.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)
