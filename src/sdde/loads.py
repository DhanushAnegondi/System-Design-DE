"""P01 full and incremental loads: the rules of claims 7, 11 to 13 and 17."""

from datetime import datetime, timedelta
from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p01"
S = pg.steps(SQL / "source.sql")
T = pg.steps(SQL / "load.sql")
FLOOR = 2  # fewer rows than this and nothing is replaced or marked
OVERLAP = timedelta(minutes=10)
Ride = dict[str, Any]
FIELDS = ("ride_id", "fare", "updated_at", "version")


def hm(stamp: datetime | None) -> str | None:
    return stamp.strftime("%H:%M") if stamp else None


def show(rows: list[Any]) -> list[list[Any]]:
    """[ride_id, fare, version, HH:MM, is_deleted?] as the page shows a row."""
    out: list[list[Any]] = []
    for ride_id, fare, stamp, version, *deleted in rows:
        out.append([ride_id, str(fare), version, hm(stamp), *deleted])
    return out


def show_rides(rides: list[Ride]) -> list[list[Any]]:
    return show([[ride[f] for f in FIELDS] for ride in rides])


def fetch(conn: pg.Conn, statement: str, params: Any = None) -> list[Any]:
    return conn.execute(statement, params).fetchall()  # type: ignore[arg-type]


def extract(src: pg.Conn, statement: str, params: Any = None) -> list[Ride]:
    """One read of the source in a Repeatable Read transaction."""
    with src.transaction():
        src.execute(S["repeatable_read"])  # type: ignore[arg-type]
        return [dict(zip(FIELDS, row, strict=True)) for row in fetch(src, S[statement], params)]


def refused(version: int, stored: int, same: bool, deleted: bool) -> str:
    """Why a row was not written."""
    if version < stored:
        return "stale"
    if deleted:
        return "conflict"  # ride IDs are never reused
    return "duplicate" if version == stored and same else "conflict"


def apply(tgt: pg.Conn, ride: Ride, upsert: str, found_by: str) -> str:
    """One ride under the watermark lock. `upsert` is the write; the mutation changes it."""
    before = fetch(tgt, T["stored"], ride)
    if fetch(tgt, upsert, ride):
        return "updated" if before else "inserted"
    fare, stamp, version, deleted = before[0]
    same = (fare, stamp) == (ride["fare"], ride["updated_at"])
    outcome = refused(ride["version"], version, same, deleted)
    if outcome == "conflict":
        tgt.execute(T["conflict"], ride | {"found_by": found_by})  # type: ignore[arg-type]
    return outcome


def incremental(
    tgt: pg.Conn,
    src: pg.Conn,
    upsert: str,
    overlap: timedelta = OVERLAP,
    rows: list[Ride] | None = None,
) -> dict[str, Any]:
    """Lock the watermark, read, merge, advance, commit. `rows` replays a kept extract."""
    with tgt.transaction():
        mark = fetch(tgt, T["lock_watermark"])[0][0]
        since = mark - overlap if mark else None
        if rows is None:
            rows = (
                extract(src, "read_since", {"since": since}) if since else extract(src, "read_all")
            )
        outcomes = {r["ride_id"]: apply(tgt, r, upsert, "load") for r in rows}
        newest = max((r["updated_at"] for r in rows), default=None)
        tgt.execute(T["advance"], {"updated_at": newest})  # type: ignore[arg-type]
        after = fetch(tgt, T["read_watermark"])[0][0]
    return {
        "since": hm(since),
        "watermark_before": hm(mark),
        "read": show_rides(rows),
        "outcomes": outcomes,
        "watermark_after": hm(after),
    }


def full(tgt: pg.Conn, rows: list[Ride]) -> dict[str, Any]:
    """Replace the whole copy with an extract, unless it is below the floor."""
    short = len(rows) < FLOOR
    if not short:
        with tgt.transaction():
            replace(tgt, rows)
    return {"extracted": len(rows), "refused": short, "copy": show(fetch(tgt, T["read_full"]))}


def replace(tgt: pg.Conn, rows: list[Ride], how: str = "full_delete") -> None:
    """Delete and insert; the caller owns the transaction."""
    tgt.execute(T[how])  # type: ignore[arg-type]
    for ride in rows:
        tgt.execute(T["full_insert"], ride)  # type: ignore[arg-type]


def reconcile(
    tgt: pg.Conn, src: pg.Conn, upsert: str, rows: list[Ride] | None = None
) -> dict[str, Any]:
    """Lock the watermark, then read the source and compare it with the copy, key by key.

    The read comes after the lock: a snapshot taken before it could miss a ride that a load
    inserts in between, and that ride would be marked deleted. `rows` replaces the read.
    """
    outcomes: dict[str, str] = {}
    with tgt.transaction():
        fetch(tgt, T["lock_watermark"])
        if rows is None:
            rows = extract(src, "read_all")
        short = len(rows) < FLOOR
        if not short:
            outcomes = {r["ride_id"]: apply(tgt, r, upsert, "reconcile") for r in rows}
            for (ride_id,) in fetch(tgt, T["live_ids"]):
                if ride_id not in outcomes:
                    tgt.execute(T["mark_deleted"], {"ride_id": ride_id})  # type: ignore[arg-type]
                    outcomes[ride_id] = "marked_deleted"
    return {
        "extracted": len(rows),
        "refused": short,
        "outcomes": dict(sorted(outcomes.items())),
        "copy": show(fetch(tgt, T["read_inc"])),
    }


def estimate() -> dict[str, int]:
    """Assumed: 10,000,000 rows of 200 bytes, 1% changed a day, hourly runs, 15-minute overlap."""
    rows, size = 10_000_000, 200
    return {
        "full_load_bytes": rows * size,
        # Each hourly run rereads 15 minutes, so a day reads 75 minutes of changes per hour.
        "incremental_bytes_a_day": rows // 100 * size * 75 // 60,
    }
