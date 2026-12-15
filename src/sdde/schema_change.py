"""G3: the loader protocol of content/claims/g3.md on an in-process DuckDB. No Kafka.

The three printed statements are in sql/upstream-schema-change/. The caller owns the committed
offset: it moves only after `load` returns.
"""

import json
import re
from collections.abc import Callable
from dataclasses import astuple, dataclass
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "upstream-schema-change"
KEY = "topic = ? AND kafka_partition = ? AND kafka_offset = ?"


@dataclass(frozen=True, slots=True)
class Record:
    topic: str
    partition: int
    offset: int
    raw: bytes

    @property
    def key(self) -> list[Any]:
        return list(astuple(self)[:3])


@dataclass(frozen=True, slots=True)
class Event:
    ride_id: str
    version: int
    fare_cents: int | None
    status: str


class Unreadable(ValueError):
    """The reader cannot turn these bytes into a ride."""


Reader = Callable[[bytes], Event]


def _event(raw: bytes, fare: Callable[[dict[str, Any]], int | None]) -> Event:
    try:
        data = json.loads(raw)
        event = Event(data["ride_id"], data["version"], fare(data), data["status"])
    except KeyError as missing:
        raise Unreadable(f"missing field {missing.args[0]}") from missing
    except (ValueError, TypeError, InvalidOperation) as bad:
        raise Unreadable(str(bad)) from bad
    if (type(event.ride_id), type(event.version), type(event.status)) != (str, int, str):
        raise Unreadable("ride_id, version or status has the wrong type")
    # The fare_cents column is a 32-bit INTEGER: a larger fare is a database error, not a parked
    # record.
    if event.fare_cents is not None and not -(2**31) <= event.fare_cents < 2**31:
        raise Unreadable("fare_cents is out of range")
    return event


def _cents(data: dict[str, Any]) -> int:
    value = data["fare_cents"]
    if type(value) is not int:
        raise Unreadable("fare_cents is not a whole number")
    return value


def _either(data: dict[str, Any]) -> int:
    if "fare_cents" in data:
        return _cents(data)
    text = data["fare"]
    if type(text) is not str:
        raise Unreadable("fare is not a decimal string")
    cents = Decimal(text) * 100  # decimal, never float
    if not cents.is_finite() or cents != cents.to_integral_value():
        raise Unreadable(f"fare {text} is not a whole number of cents")
    return int(cents)


def read_old(raw: bytes) -> Event:
    """The reader that was running at 08:00: it requires fare_cents."""
    return _event(raw, _cents)


def read_both(raw: bytes) -> Event:
    return _event(raw, _either)


def read_lenient(raw: bytes) -> Event:
    """The mistake: a missing fare_cents becomes an empty fare, with no error."""
    return _event(raw, lambda data: data.get("fare_cents"))


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute((SQL / "schema.sql").read_text("utf-8"))
    return con


def _printed(con: duckdb.DuckDBPyConnection, name: str, values: dict[str, Any]) -> list[Any]:
    """A printed statement with its example VALUES line swapped for this record's values."""
    sql, swapped = re.subn(
        r"VALUES \(.*\)",
        f"VALUES ({', '.join('$' + column for column in values)})",
        (SQL / f"{name}.sql").read_text("utf-8"),
    )
    assert swapped == 1, name
    return con.execute(sql, values).fetchall()


def _write(con: duckdb.DuckDBPyConnection, event: Event, repair: bool) -> str:
    values = {
        "ride_id": event.ride_id,
        "version": event.version,
        "fare_cents": event.fare_cents,
        "status": event.status,
    }
    if _printed(con, "upsert", values) == [(1,)]:
        return "applied"
    stored = con.execute(
        "SELECT version, fare_cents, status FROM rides WHERE ride_id = ?", [event.ride_id]
    ).fetchone()
    assert stored is not None
    if stored[0] > event.version:
        return "superseded"
    if stored[1:] == (event.fare_cents, event.status):
        return "repeat"
    if repair and _printed(con, "repair_fill", values) == [(1,)]:
        return "applied"
    return "conflict"


def _park(con: duckdb.DuckDBPyConnection, record: Record, reason: str) -> None:
    con.execute(
        "INSERT INTO parked VALUES (?, ?, ?, ?, ?, 'open') ON CONFLICT DO NOTHING",
        [*record.key, record.raw, reason],
    )


def _transaction(con: duckdb.DuckDBPyConnection, work: Callable[[], str]) -> str:
    con.execute("BEGIN")
    try:
        outcome = work()
    except BaseException:
        con.execute("ROLLBACK")
        raise
    con.execute("COMMIT")
    return outcome


def load(
    con: duckdb.DuckDBPyConnection,
    record: Record,
    read: Reader = read_both,
    *,
    park: bool = False,
    repair: bool = False,
) -> str:
    """One record, one transaction. Without `park`, an unreadable record raises and stays unseen."""

    def work() -> str:
        columns = ("topic", "kafka_partition", "kafka_offset")
        seen_key: dict[str, Any] = dict(zip(columns, record.key, strict=True))
        if not _printed(con, "seen_insert", seen_key) and not repair:
            return "already_seen"
        try:
            event = read(record.raw)
        except Unreadable:
            if not park:
                raise
            _park(con, record, "unreadable")
            outcome = "parked"
        else:
            outcome = _write(con, event, repair)
            if outcome == "conflict":
                _park(con, record, "conflict")
        con.execute(f"UPDATE seen SET outcome = ? WHERE {KEY}", [outcome, *record.key])
        return outcome

    return _transaction(con, work)


def replay(con: duckdb.DuckDBPyConnection, record: Record, read: Reader = read_both) -> str:
    """A parked record again; its seen outcome and parked status change in the same transaction."""

    def work() -> str:
        row = con.execute(f"SELECT raw FROM parked WHERE {KEY}", record.key).fetchone()
        if row is None:
            raise LookupError(f"nothing parked at offset {record.offset}")
        try:
            event = read(row[0])
        except Unreadable:
            return "parked"
        outcome = _write(con, event, repair=False)
        con.execute(f"UPDATE seen SET outcome = ? WHERE {KEY}", [outcome, *record.key])
        con.execute(f"UPDATE parked SET status = ? WHERE {KEY}", [outcome, *record.key])
        return outcome

    return _transaction(con, work)


def parked(con: duckdb.DuckDBPyConnection) -> list[tuple[Any, ...]]:
    return con.execute(
        "SELECT kafka_offset, reason, status FROM parked ORDER BY kafka_offset"
    ).fetchall()
