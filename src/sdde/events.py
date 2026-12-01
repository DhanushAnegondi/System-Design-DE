"""M8 events and semi-structured data: the parse job of claim 12."""

from typing import Any

import psycopg

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "modeling" / "events"
L = pg.steps(SQL / "queries" / "loader.sql")
V1 = {1: "temp_c"}  # schema version -> the name of the temperature key
V2 = V1 | {2: "temperature_c"}


class _KeyTaken(Exception):
    """A reading key already written by another event: undo this message's rows."""


def load(conn: pg.Conn, ingest_id: int, rules: dict[int, str], check_version: bool = True) -> None:
    """One delivery in one transaction. `check_version=False` is the mutation."""
    params: dict[str, Any] = {"ingest_id": ingest_id}
    with conn.transaction():
        version, readings = pg.query(conn, L["head"], params)[0]

        def record(outcome: str, reason: str | None = None) -> None:
            row = {"schema_version": version, "outcome": outcome, "reason": reason}
            pg.query(conn, L["record"], params | row)

        if check_version and version not in rules:
            return record("rejected", "unknown_version")
        params["temp_key"] = rules.get(version, "temp_c")
        if pg.query(conn, L["bad_types"], params)[0][0]:
            return record("rejected", "bad_type")
        try:
            with conn.transaction():  # a savepoint: event and readings go together
                if not pg.query(conn, L["insert_event"], params):
                    same = pg.query(conn, L["same_body"], params)[0][0]
                    return record("duplicate") if same else record("held", "content_conflict")
                if len(pg.query(conn, L["insert_readings"], params)) != readings:
                    raise _KeyTaken
        except _KeyTaken:
            return record("held", "reading_conflict")
        record("accepted")


def parse(conn: pg.Conn, step: str, rules: dict[int, str], check_version: bool = True) -> None:
    """Run the job over `not_parsed` or `rejected` deliveries, in arrival order."""
    for (ingest_id,) in pg.query(conn, L[step]):
        load(conn, ingest_id, rules, check_version)


def refusal(conn: pg.Conn, sql: str) -> dict[str, str | None]:
    """The error the server raised, with its own words."""
    try:
        pg.query(conn, sql)
    except psycopg.Error as exc:
        return {"sql": sql, "sqlstate": exc.sqlstate, "error": exc.diag.message_primary}
    raise RuntimeError(f"the statement was accepted: {sql}")


def estimate() -> dict[str, int]:
    """Assumed: 20,000 fridges, one message a minute, 2 readings, 400 bytes a message."""
    messages = 20_000 * 1_440
    return {
        "messages_a_day": messages,
        "raw_bytes_a_day": messages * 400,
        "reading_rows_a_day": messages * 2,
    }
