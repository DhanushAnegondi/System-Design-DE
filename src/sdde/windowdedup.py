"""P05: drop copies of an event ID within a window, with the state and the offset in PostgreSQL.

`python -m sdde.windowdedup '<json options>'` is the same consumer in its own process, so the
capture can kill it before a commit or restart it with empty memory.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import hashlib
import json
import sys
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from confluent_kafka import TopicPartition

from sdde import kafkabox
from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p05"
Q = pg.steps(SQL / "steps.sql")
TOPIC = "readings"
FOREVER = timedelta.max
Memory = dict[str, tuple[datetime, str]]
Rule = Callable[[tuple[datetime, str] | None, datetime, str, timedelta | None], str]


def decide(
    stored: tuple[datetime, str] | None,
    received: datetime,
    content_hash: str,
    window: timedelta | None,
) -> str:
    """A copy is a stored ID not more than `window` after its first time. None means no dedup."""
    if window is None or stored is None or received - stored[0] > window:
        return "accepted"
    return "repeat" if content_hash == stored[1] else "conflict"


def estimate() -> dict[str, int]:
    """Assumed: 10,000 sensors, one reading a minute, 100 bytes per remembered ID."""
    sensors, bytes_each = 10_000, 100
    return {
        "readings_per_second": round(sensors / 60),
        "ids_10_minutes": sensors * 10,
        "bytes_10_minutes": sensors * 10 * bytes_each,
        "ids_24_hours": sensors * 1_440,
        "bytes_24_hours": sensors * 1_440 * bytes_each,
    }


def consume(
    conn: pg.Conn,
    window: timedelta | None,
    *,
    memory: Memory | None = None,
    stop_after: int | None = None,
    pause_at: int | None = None,
    rule: Rule = decide,
    offset_check: bool = True,
) -> dict[str, int]:
    """Seek to the stored offset and handle each record in one transaction, to the log's end."""
    c = kafkabox.consumer("p05")
    place = {"topic": TOPIC, "partition": 0}
    stored_offset = pg.query(conn, Q["start_at"], place)
    start = stored_offset[0][0] if stored_offset else 0
    read = 0
    try:
        _, high = c.get_watermark_offsets(TopicPartition(TOPIC, 0), timeout=30)
        c.assign([TopicPartition(TOPIC, 0, start)])
        offset = start
        while offset < high and (stop_after is None or offset <= stop_after):
            message = c.poll(30)
            if message is None or message.error() or message.offset() != offset:
                raise RuntimeError(f"cannot read {TOPIC} at offset {offset}")
            value = message.value()
            assert value is not None
            with conn.transaction():
                handle(conn, place | {"offset": offset}, value, window, memory, rule, offset_check)
                if offset == pause_at:
                    print("paused", flush=True)
                    sys.stdin.readline()  # the capture kills this process here
            offset += 1
            read += 1
    finally:
        c.close()
    return {"start": start, "records_read": read}


def handle(
    conn: pg.Conn,
    place: dict[str, Any],
    value: bytes,
    window: timedelta | None,
    memory: Memory | None,
    rule: Rule,
    offset_check: bool,
) -> None:
    """The writes of one record. An offset already handled only moves the position."""
    if not (offset_check and pg.query(conn, Q["offset_done"], place)):
        record = json.loads(value)
        content = {k: record[k] for k in ("sensor_id", "measured_at", "temperature")}
        digest = hashlib.sha256(json.dumps(content, sort_keys=True).encode()).hexdigest()
        row = place | record | {"content_hash": digest}
        received = datetime.fromisoformat(record["received_at"])
        if memory is None:
            found = conn.execute(Q["read_seen"], row).fetchone()  # type: ignore[arg-type]
            stored = (found[0], found[1]) if found else None
        else:
            stored = memory.get(record["event_id"])
        verdict = rule(stored, received, digest, window)
        if verdict == "accepted":
            if memory is None:
                pg.query(conn, Q["write_seen"], row)
            else:
                memory[record["event_id"]] = (received, digest)
            pg.query(conn, Q["add_reading"], row)
        kept = json.dumps(content) if verdict == "conflict" else None
        pg.query(conn, Q["add_outcome"], row | {"outcome": verdict, "content": kept})
    pg.query(conn, Q["set_position"], place)


if __name__ == "__main__":
    options = json.loads(sys.argv[1])
    with pg.session() as connection:
        done = consume(
            connection,
            timedelta(minutes=10),
            memory={} if options.get("memory") else None,
            stop_after=options.get("stop_after"),
            pause_at=options.get("pause_at"),
        )
    print(json.dumps(done), flush=True)
