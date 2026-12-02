"""P13: context in record headers, copied to columns by a loader on PostgreSQL."""

import json
from collections.abc import Callable
from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p13"
Q = pg.steps(SQL / "steps.sql")
Headers = list[tuple[str, bytes]] | None  # as confluent-kafka returns them, in order
Place = tuple[str, int, int]  # topic, partition, offset


def columns(headers: Headers) -> dict[str, str]:
    """One value per key: the last one added."""
    return {name: value.decode() for name, value in headers or []}


def old_reader(value: bytes) -> int | None:
    """A reader written before any wrapper: it looks for the amount at the top level."""
    return json.loads(value).get("amount_cents")


def row(place: Place, value: bytes, headers: Headers) -> dict[str, Any]:
    context = columns(headers)
    payload = json.loads(value)
    return {
        **{name: context.get(name) for name in ("event_id", "producer", "schema_version")},
        "ride_id": payload["ride_id"],
        "amount_cents": payload["amount_cents"],
        **dict(zip(("topic", "partition", "offset"), place, strict=True)),
    }


def load(
    conn: pg.Conn,
    place: Place,
    value: bytes,
    headers: Headers,
    before_commit: Callable[[], None] = lambda: None,
) -> tuple[str, str | None]:
    """One record in one transaction. The caller commits the offset after this returns.

    `before_commit` is where the capture stops the loader with nothing committed.
    """
    new = row(place, value, headers)
    with conn.transaction():
        if pg.query(conn, Q["seen"], new):
            return "redelivery", None
        outcome, reason = "accepted", None
        if new["event_id"] is None:
            outcome, reason = "held", "no event_id"
        elif not pg.query(conn, Q["insert_payment"], new):
            # The same event ID is stored: only the payload decides, not headers or ingest time.
            if pg.query(conn, Q["read_payment"], new)[0] == [new["ride_id"], new["amount_cents"]]:
                outcome = "duplicate"
            else:
                outcome, reason = "held", "conflict"
        pg.query(conn, Q["record_outcome"], new | {"outcome": outcome, "reason": reason})
        before_commit()
    return outcome, reason


def estimate() -> dict[str, float]:
    """Assumed: 500 events a second, 200 bytes of payload, 150 of headers, 3 copies."""
    records = 500 * 86_400
    return {
        "records_per_day": records,
        "payload_gb": records * 200 / 1e9,
        "header_gb": records * 150 / 1e9,
        "with_copies_gb": records * 350 * 3 / 1e9,
        "ten_times_with_copies_gb": records * 350 * 30 / 1e9,
    }
