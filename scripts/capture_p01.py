"""P01 full and incremental loads on PostgreSQL 16.

`uv run python scripts/capture_patterns.py p01` (add `--mutate` to drop the upsert's version
condition and write results/batch8/mutant-p01.json). Needs Docker. Writes
data/patterns/p01/captured/capture.json. Steps s1 to s10 follow content/claims/p01.md; s8 runs
after s9, because s9 needs the watermark still at 10:10.
"""

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from functools import partial
from typing import Any

from sdde import loads
from sdde import pgcapture as pg

SQL = loads.SQL
S, T = loads.S, loads.T
OUT = pg.ROOT / "data" / "patterns" / "p01" / "captured" / "capture.json"
CONDITION = "t.version < excluded.version AND "


def at(clock: str) -> datetime:
    hour, minute = map(int, clock.split(":"))
    return datetime(2026, 11, 20, hour, minute, tzinfo=UTC)


def ride(ride_id: str, fare: str, clock: str, version: int = 1) -> loads.Ride:
    return {"ride_id": ride_id, "fare": Decimal(fare), "updated_at": at(clock), "version": version}


def put(conn: pg.Conn, *rides: loads.Ride) -> None:
    for row in rides:
        conn.execute(S["put"], row)  # type: ignore[arg-type]


def read(conn: pg.Conn, name: str) -> list[list[Any]]:
    return loads.show(loads.fetch(conn, T[name]))


def source(conn: pg.Conn) -> list[list[Any]]:
    return loads.show(loads.fetch(conn, S["read_all"]))


def watermark(conn: pg.Conn) -> str | None:
    return loads.hm(loads.fetch(conn, T["read_watermark"])[0][0])


def seen(conn: pg.Conn) -> dict[str, Any]:
    """r04's fare in the copy and the watermark, as this connection sees them."""
    return {"r04": dict((r[0], r[1]) for r in read(conn, "read_inc"))["r04"],
            "watermark": watermark(conn)}  # fmt: skip


def steps_1_to_7(tgt: pg.Conn, src: pg.Conn, upsert: str) -> dict[str, Any]:
    run = partial(loads.incremental, tgt, src, upsert)
    everything = partial(loads.extract, src, "read_all")
    out: dict[str, Any] = {}

    def step(**extra: Any) -> dict[str, Any]:
        done = run(**extra)
        return done | {"copy": read(tgt, "read_inc")}

    put(src, ride("r01", "2.00", "09:00"), ride("r02", "3.00", "09:10"),
        ride("r03", "4.00", "09:20"))  # fmt: skip
    kept = everything()
    out["s1"] = {"full": loads.full(tgt, everything()), "run": step()}

    put(src, ride("r02", "3.50", "10:00", 2), ride("r04", "5.00", "10:02"))
    src.execute(S["delete"], {"ride_id": "r01"})  # type: ignore[arg-type]
    out["s2"] = {"full": loads.full(tgt, everything()), "run": step()}

    with pg.session() as late, late.transaction():
        put(late, ride("r05", "6.00", "10:03"))  # stays open while the run reads
        put(src, ride("r06", "7.00", "10:04"))
        while_open = step()
    # Without overlap: run it, look, undo it.
    with tgt.transaction(force_rollback=True):
        without = step(overlap=timedelta(0))
    out["s3"] = {"while_open": while_open, "without_overlap": without, "with_overlap": step()}
    put(src, ride("r07", "8.00", "09:50"))
    out["s3"]["after_r07"] = step()

    out["s4"] = step(rows=kept)

    put(src, ride("r03", "4.40", "09:20"))  # same stamp, same version
    unseen = step()
    out["s5"] = {"run": unseen, "source": source(src), "copy": unseen["copy"]}

    s6: dict[str, Any] = {"reconcile": loads.reconcile(tgt, src, upsert)}
    s6["replay_s1"] = step(rows=kept)
    s6["replay_higher"] = step(rows=[ride("r01", "9.99", "09:00", 2)])
    s6["short_read"] = loads.reconcile(tgt, src, upsert, rows=everything()[:1])
    put(src, ride("r05", "6.50", "09:30", 2))  # a newer version with an old stamp
    s6["again"] = loads.reconcile(tgt, src, upsert)
    s6["conflicts"] = loads.fetch(tgt, T["read_conflicts"])
    s6["conflicts"] = [[a, b, str(c), d] for a, b, c, d in s6["conflicts"]]
    out["s6"] = s6

    put(src, ride("r04", "5.50", "10:10", 2))
    cut = pg.session()
    cut.execute("BEGIN")
    written = loads.incremental(cut, src, upsert)
    inside = seen(cut)
    cut.close()  # no commit
    out["s7"] = {"cut_run": written, "inside": inside, "after_crash": seen(tgt), "rerun": step()}
    return out


def pages(src: pg.Conn) -> dict[str, Any]:
    put(src, ride("r08", "9.00", "10:20"), ride("r09", "10.00", "10:20"),
        ride("r10", "11.00", "10:20"))  # fmt: skip
    first = loads.extract(src, "page_time", {"since": at("10:10")})
    rest = loads.extract(src, "page_time", {"since": first[-1]["updated_at"]})
    with pg.session() as reader, reader.transaction():
        reader.execute(S["repeatable_read"])  # type: ignore[arg-type]
        one = loads.fetch(reader, S["page_time"], {"since": at("10:10")})
        put(src, ride("r11", "12.00", "10:21"))  # commits between the two pages
        last = {"updated_at": one[-1][2], "ride_id": one[-1][0]}
        two = loads.fetch(reader, S["page_key"], last)
    return {
        "page_size": 2,
        "since": "10:10",
        "by_time": [loads.show_rides(first), loads.show_rides(rest)],
        "by_key": [loads.show(one), loads.show(two)],
        "new_read": loads.show_rides(loads.extract(src, "read_since", {"since": at("10:20")})),
    }


def lock_wait(tgt: pg.Conn, src: pg.Conn, upsert: str) -> dict[str, Any]:
    """Run A holds the watermark lock and has advanced it; run B asks for the lock."""
    before = watermark(tgt)
    with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
        b.execute("SET statement_timeout = '60s'")
        a.execute("BEGIN")
        first = loads.incremental(a, src, upsert)
        second = pool.submit(loads.fetch, b, T["lock_watermark"])
        deadline = time.monotonic() + 20
        try:
            while True:
                if second.done() or time.monotonic() > deadline:
                    raise RuntimeError("run B never waited on run A's lock")
                row = loads.fetch(tgt, T["waiting"], {"pid": b.info.backend_pid})[0]
                if row[0] == "Lock":
                    break
                time.sleep(0.05)
            done_early = second.done()
        finally:
            a.execute("COMMIT")
        got = second.result(timeout=20)[0][0]
    return {
        "watermark_before": before,
        "a": first,
        "b_waiting": {"wait_event_type": row[0], "wait_event": row[1]},
        "b_done_before_commit": done_early,
        "b_read": loads.hm(got),
    }


def replace_safety(tgt: pg.Conn, src: pg.Conn) -> dict[str, Any]:
    everything = loads.extract(src, "read_all")
    out: dict[str, Any] = {"before": read(tgt, "read_full")}
    writer = pg.session()
    writer.execute("BEGIN")
    loads.replace(writer, everything)
    out["writer_during"] = read(writer, "read_full")
    out["reader_during"] = read(tgt, "read_full")
    writer.close()  # no commit
    out["after_crash"] = read(tgt, "read_full")
    out["empty"] = loads.full(tgt, [])
    out["one_row"] = loads.full(tgt, everything[:1])
    with pg.session() as old, old.transaction():
        old.execute(S["repeatable_read"])  # type: ignore[arg-type]
        old.execute("SELECT 1")  # takes the snapshot without locking rides_full
        with pg.session() as other, other.transaction():
            other.execute("SET LOCAL statement_timeout = '20s'")
            loads.replace(other, everything, "full_truncate")
        out["old_snapshot_rows"] = loads.fetch(old, T["count_full"])[0][0]
    out["rows_after_truncate_reload"] = loads.fetch(tgt, T["count_full"])[0][0]
    return out


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    pg.script(conn, SQL / "001_schema.sql")
    upsert = T["upsert"]
    if mutate:
        assert CONDITION in upsert
        upsert = upsert.replace(CONDITION, "")
    with pg.session() as tgt, pg.session() as src:
        for c in (conn, tgt, src):
            c.execute("SET TimeZone = 'UTC'")
        out = steps_1_to_7(tgt, src, upsert)
        out["s9"] = pages(src)
        out["s8"] = lock_wait(tgt, src, upsert)
        out["s10"] = replace_safety(tgt, src)
    return (
        {
            "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))},
            "floor_rows": loads.FLOOR,
            "overlap_minutes": loads.OVERLAP.seconds // 60,
        }
        | dict(sorted(out.items(), key=lambda kv: int(kv[0][1:])))
        | {"estimate": loads.estimate()}
    )


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch8" / "mutant-p01.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)
