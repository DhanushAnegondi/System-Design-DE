"""P02 replication with transformation: the copy jobs of claims 5 to 7, 13 and 14."""

from collections.abc import Callable
from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p02"
S = pg.steps(SQL / "source.sql")
T = pg.steps(SQL / "load.sql")
KEYS = ("demo-key-1", "demo-key-2")  # demo values, committed on purpose


def rows(conn: pg.Conn, statement: str, params: Any = None) -> list[Any]:
    return conn.execute(statement, params).fetchall()  # type: ignore[arg-type]


def table(conn: pg.Conn, statement: str) -> dict[str, Any]:
    out = pg.run(conn, statement)
    return {k: v for k, v in out.items() if k != "sql"}


def copy_asis(tgt: pg.Conn) -> None:
    with tgt.transaction():
        tgt.execute(T["delete_asis"])  # type: ignore[arg-type]
        tgt.execute(T["copy_asis"])  # type: ignore[arg-type]


def replace(tgt: pg.Conn, name: str, delete: str, insert: str, found: list[Any]) -> None:
    """Delete and insert one table; the caller owns the transaction."""
    assert found, f"empty read of {name}: nothing replaced"
    tgt.execute(T[delete])  # type: ignore[arg-type]
    with tgt.cursor() as cur:
        cur.executemany(T[insert], found)  # type: ignore[arg-type]


def copy_masked(
    tgt: pg.Conn,
    src: pg.Conn,
    select: dict[str, str],
    rider_key: str = KEYS[0],
    ticket_key: str = KEYS[0],
    between: Callable[[], object] = lambda: None,
) -> None:
    """Read both tables in one snapshot, then replace both copies in one transaction.

    `select` is the source SQL (the mutation changes it); `between` runs between the two reads.
    """
    with src.transaction():
        src.execute(S["repeatable_read"])  # type: ignore[arg-type]
        riders = rows(src, select["riders_masked"], {"key": rider_key})
        between()
        tickets = rows(src, select["tickets_masked"], {"key": ticket_key})
    with tgt.transaction():
        replace(tgt, "riders", "delete_riders", "insert_rider", riders)
        replace(tgt, "tickets", "delete_tickets", "insert_ticket", tickets)


def estimate() -> dict[str, int]:
    """Assumed: 1,000,000 riders, 200 bytes a row, one full copy a night, 64-hex-character token."""
    riders = 1_000_000
    return {"read_bytes": riders * 200, "token_bytes": riders * 64}
