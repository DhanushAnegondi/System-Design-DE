"""P11 versioned view swap: build, check, publish and roll back on PostgreSQL 16."""

from collections.abc import Callable
from typing import Any, LiteralString, cast

import psycopg

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p11"
Q = pg.steps(SQL / "steps.sql")
PUBLISH = Q["publish"]
LOCK_TIMEOUT = "2s"  # assumed; claim 11


def text(name: str, version: int = 0) -> str:
    return Q[name].replace("{version}", str(int(version)))


def rows(conn: pg.Conn, name: str, version: int = 0, **params: Any) -> list[list[Any]]:
    return pg.query(conn, text(name, version), params or None)


def release(conn: pg.Conn) -> dict[str, int]:
    live, highest = rows(conn, "release")[0]
    return {"live_version": live, "highest_version": highest}


def build(conn: pg.Conn, version: int, rates: dict[str, int]) -> None:
    rows(conn, "build", version)
    for zone, cents in rates.items():
        rows(conn, "add_rate", version, zone=zone, cents=cents)


def problems(conn: pg.Conn, version: int) -> dict[str, list[str]]:
    return {
        name: [row[0] for row in rows(conn, name, version)]
        for name in ("missing_zones", "bad_prices")
    }


def switch(
    conn: pg.Conn,
    expected: int,
    new: int,
    statement: str,
    timeout: str = LOCK_TIMEOUT,
) -> int:
    """One transaction: the release row, then the view only if that row changed.

    `statement` is the publish or the roll back update. Returns the release rows changed.
    """
    with conn.transaction():
        rows(conn, "lock_timeout", timeout=timeout)
        changed = conn.execute(
            cast("LiteralString", statement), {"expected": expected, "new": new}
        ).rowcount
        if changed == 1:
            rows(conn, "replace_view", new)
    return changed


def publish(conn: pg.Conn, expected: int, new: int, statement: str = PUBLISH, **kw: Any) -> int:
    """A version that fails the checks is not published."""
    if any(problems(conn, new).values()):
        return 0
    return switch(conn, expected, new, statement, **kw)


def roll_back(conn: pg.Conn, expected: int, target: int) -> int:
    return switch(conn, expected, target, Q["roll_back"])


def sqlstate(action: Callable[[], object]) -> str | None:
    """The SQLSTATE `action` raised, or None when it succeeded."""
    try:
        action()
    except psycopg.Error as exc:
        return exc.sqlstate
    return None


def estimate() -> dict[str, int]:
    """Assumed: 10,000,000 rows, 100 bytes a row, 3 versions kept, before indexes."""
    version = 10_000_000 * 100
    return {"version_bytes": version, "kept_bytes": version * 3}
