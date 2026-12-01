"""M4 loaders: the station dimension and the ride facts. One batch = one transaction.

Both loads take one transaction-scoped advisory lock, so they run serially. `fail` marks where the
capture cuts the loader; `pause` runs inside the transaction, after the late check (dimension) or
after the key lookup (rides).
"""

from collections.abc import Callable
from typing import Any, LiteralString, cast

from sdde import pgcapture as pg
from sdde.saas import digest, do

SQL = pg.ROOT / "sql" / "modeling" / "scd"
LOAD = pg.steps(SQL / "003_load.sql")

Input = dict[str, Any]
Pause = Callable[[], None]


class MultipleMatches(Exception):
    """A ride matched two station versions: a load error, nothing is written."""


def dim_load(
    conn: pg.Conn,
    batch_id: str,
    inputs: list[Input],
    fail: str | None = None,
    pause: Pause | None = None,
    load: dict[str, str] = LOAD,
) -> dict[str, Any]:
    stations = [i["station_id"] for i in inputs]
    if len(set(stations)) != len(stations):
        return {"status": "batch_rejected", "outcomes": []}
    payload = digest(inputs)
    with conn.transaction():
        do(conn, load["lock"])
        if not do(conn, load["new_batch"], (batch_id, payload)):
            if do(conn, load["batch_hash"], (batch_id,))[0][0] != payload:
                return {"status": "batch_rejected", "outcomes": []}
            return {"status": "stored", "outcomes": pg.query(conn, load["outcomes"], (batch_id,))}
        do(conn, load["input_table"])
        for number, item in enumerate(inputs, 1):
            # The digest covers every submitted field, including operation and effective time.
            row_hash = digest({k: v for k, v in item.items() if k != "source_version"})
            do(conn, load["input"], item | {"input_no": number, "row_hash": row_hash})
        do(conn, load["decide"])
        if pause:
            pause()
        do(conn, load["hold"], (batch_id,))
        do(conn, load["close"])
        if fail == "after_merge":
            conn.close()
            raise pg.Crash
        for step in ("insert", "overwrite", "advance"):
            do(conn, load[step])
        do(conn, load["record"], (batch_id,))
        outcomes = pg.query(conn, load["outcomes"], (batch_id,))
    if fail == "after_commit":
        raise pg.Crash
    return {"status": "loaded", "outcomes": outcomes}


def keys_per_ride(conn: pg.Conn, rides: list[str], table: str = "scd.dim_station") -> list[Any]:
    statement = LOAD["match_rides"].replace("scd.dim_station", table)
    return conn.execute(cast("LiteralString", statement), (rides,)).fetchall()


def ride_load(
    conn: pg.Conn, rides: list[str], pause: Pause | None = None, table: str = "scd.dim_station"
) -> list[list[str]]:
    """Facts for rides with exactly one active version; unmatched and inactive rides are held."""
    out: list[list[str]] = []
    with conn.transaction():
        do(conn, LOAD["lock"])
        matches = keys_per_ride(conn, rides, table)
        if any(count > 1 for _, count, _, _ in matches):
            raise MultipleMatches
        if pause:
            pause()
        for ride_id, count, station_key, active in matches:
            if count == 1 and active:
                do(conn, LOAD["fact"], (station_key, ride_id))
                out.append([ride_id, "loaded"])
            else:
                reason = "inactive" if count == 1 else "unmatched"
                do(conn, LOAD["hold_ride"], (ride_id, reason))
                out.append([ride_id, reason])
    return out
