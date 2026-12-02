"""P08: merge a batch of stock changes by source version, and undo a run. One writer.

One run = one transaction. The input hash is over the raw records as received, so corrected
conversion code still meets the same hash. `fail` marks where the capture cuts the writer.
"""

from collections.abc import Callable
from typing import Any

from sdde import pgcapture as pg
from sdde.saas import digest, do

SQL = pg.ROOT / "sql" / "patterns" / "p08"
MERGE = pg.steps(SQL / "003_merge_run.sql")
UNDO = pg.steps(SQL / "004_undo.sql")

# store, product, operation, count, unit ("unit" or "case"), source version
Raw = tuple[str, str, str, int | None, str, int]
CASE_SIZE = 12  # bottles in a case


def to_bottles(count: int, unit: str) -> int:
    return count * CASE_SIZE if unit == "case" else count


def cases_as_bottles(count: int, unit: str) -> int:
    """The unit bug: a case count is written as if it counted bottles."""
    return count


def merge_run(
    conn: pg.Conn,
    batch_id: str,
    raw: list[Raw],
    convert: Callable[[int, str], int] = to_bottles,
    fail: str | None = None,
    sql: dict[str, str] = MERGE,
) -> dict[str, Any]:
    payload = digest(raw)
    with conn.transaction():
        stored = do(conn, sql["stored_runs"], (batch_id,))
        if any(row[1] != payload for row in stored):
            return {"status": "batch_rejected", "outcomes": []}
        applied = [row[0] for row in stored if row[2] == "applied"]
        if applied:
            return {"status": "stored", "outcomes": pg.query(conn, sql["outcomes"], (applied[0],))}
        do(conn, sql["input_table"])
        for number, (store, product, op, count, unit, version) in enumerate(raw, 1):
            qty = None if count is None else convert(count, unit)
            do(conn, sql["input"], (number, store, product, op, qty, version))
        if do(conn, sql["tied_versions"]):
            do(conn, "DROP TABLE batch_input")
            return {"status": "batch_rejected", "outcomes": []}
        do(conn, sql["choose"])
        run_no = do(conn, sql["new_run"], (batch_id, payload))[0][0]
        for step in ("classify", "before_images"):
            do(conn, sql[step], (run_no,))
        do(conn, sql["merge"])
        outcomes = pg.query(conn, sql["outcomes"], (run_no,))
        do(conn, sql["cleanup"])
        if fail == "before_commit":
            conn.close()
            raise pg.Crash
    if fail == "after_commit":
        raise pg.Crash
    return {"status": "applied_run", "run_no": run_no, "outcomes": outcomes}


def undo(conn: pg.Conn, run_no: int) -> str:
    params = {"run": run_no}
    with conn.transaction():
        if do(conn, UNDO["status"], params)[0][0] == "undone":
            return "already_undone"
        if do(conn, UNDO["later_applied"], params)[0][0]:
            return "refused"
        for step in ("restore", "remove_created", "mark_undone"):
            do(conn, UNDO[step], params)
    return "undone"
