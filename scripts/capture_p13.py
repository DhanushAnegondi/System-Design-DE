"""P13 envelopes and metadata columns: Kafka 4.4 record headers and a loader on PostgreSQL 16.

Run as `uv run python scripts/capture_patterns.py p13`. Needs Docker. Writes
data/patterns/p13/captured/capture.json and removes both containers. `--mutate` drops the event-ID
condition, so only the coordinates deduplicate, and writes results/batch11/mutant-p13.json.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import hashlib
import json
import sys
from contextlib import suppress
from typing import Any

import psycopg
from confluent_kafka import TopicPartition

from sdde import envelope as e
from sdde import kafkabox
from sdde import pgcapture as pg
from sdde.capture.kafka import INSIDE, tool

OUT = pg.ROOT / "data" / "patterns" / "p13" / "captured" / "capture.json"
CONDITION = "ON CONFLICT (event_id) DO NOTHING\n"
GROUP = "payment-loader"
# event ID, ride, cents, producer release (None: the header is left out). Offsets 0 to 5.
DELIVERIES: list[tuple[str, str, int, str | None]] = [
    ("e1", "r1", 450, "pay-1.4"),
    ("e2", "r2", 300, "pay-1.4"),
    ("e3", "r3", 900, "pay-1.5"),
    ("e2", "r2", 300, "pay-1.4"),
    ("e1", "r1", 999, "pay-1.5"),
    ("e4", "r4", 500, None),
]
FORWARDER = "forwarder-2.0"


def payment(
    event_id: str | None, ride: str, cents: int, producer: str | None
) -> tuple[str, dict[str, Any], list[tuple[str, bytes]]]:
    """Key, value and headers of one record. The value holds the payment alone."""
    named = (("event_id", event_id), ("schema_version", "1"), ("producer", producer))
    headers = [(name, value.encode()) for name, value in named if value is not None]
    return ride, {"ride_id": ride, "amount_cents": cents}, headers


def text(headers: e.Headers) -> list[list[str]]:
    return [[name, value.decode()] for name, value in headers or []]


def console(topic: str, count: int) -> list[str]:
    """The records as the broker's own console consumer prints them."""
    printed = tool(
        "kafka-console-consumer.sh",
        "--bootstrap-server",
        INSIDE,
        "--topic",
        topic,
        "--partition",
        "0",
        "--offset",
        "earliest",
        "--max-messages",
        str(count),
        "--timeout-ms",
        "30000",
        "--formatter-property",
        "print.offset=true",
        "--formatter-property",
        "print.headers=true",
    )
    return printed.splitlines()


class Loader:
    """A member of the loader's group on one partition, starting at the committed offset."""

    def __init__(self, topic: str, start: int | None = None) -> None:
        self.at = TopicPartition(topic, 0)
        self.consumer = kafkabox.consumer(GROUP)
        if start is None:
            start = self.committed() or 0
        self.consumer.assign([TopicPartition(topic, 0, start)])

    def committed(self) -> int | None:
        offset = self.consumer.committed([self.at], timeout=30)[0].offset
        return offset if offset >= 0 else None

    def next(self) -> Any:
        message = self.consumer.poll(30)
        if message is None or message.error():
            raise RuntimeError(f"cannot read {self.at.topic}")
        return message


def load(conn: pg.Conn, message: Any, **crash: Any) -> list[Any]:
    """[offset, outcome, reason]."""
    place = (message.topic(), message.partition(), message.offset())
    try:
        found = e.load(conn, place, message.value(), message.headers(), **crash)
    except psycopg.errors.UniqueViolation as exc:  # reached only by the mutated loader
        found = ("error", exc.diag.constraint_name)
    return [message.offset(), *found]


def counts(conn: pg.Conn) -> dict[str, int]:
    payment_rows, outcome_rows = pg.query(conn, e.Q["row_counts"])[0]
    return {"payment": payment_rows, "outcome": outcome_rows}


def deliver_all(conn: pg.Conn) -> dict[str, Any]:
    """Read the six offsets of `payments`, committing the offset after each load."""
    loader = Loader("payments", start=0)
    steps: list[list[Any]] = []
    for _ in DELIVERIES:
        message = loader.next()
        place = (message.topic(), message.partition(), message.offset())
        pg.query(conn, e.Q["append"], e.row(place, message.value(), message.headers()))
        steps.append(load(conn, message))
        loader.consumer.commit(message=message, asynchronous=False)
    loader.consumer.close()
    rows, total = pg.query(conn, e.Q["appended_totals"])[0]
    return {
        "steps": steps,
        "payment": pg.query(conn, e.Q["payment_rows"]),
        "outcome": pg.query(conn, e.Q["outcome_rows"], {"topic": "payments"}),
        "total_cents": pg.query(conn, e.Q["total"])[0][0],
        "rows_by_pay_1_5": [
            r[0] for r in pg.query(conn, e.Q["by_producer"], {"producer": "pay-1.5"})
        ],
        "empty_producer": pg.query(conn, e.Q["empty_producer"])[0][0],
        "appended": {"rows": rows, "total_cents": total},
    }


def headers_and_value() -> dict[str, Any]:
    """S1: the same payment with and without headers."""
    key, value, headers = payment("e1", "r1", 450, "pay-1.4")
    kafkabox.new_topic("payments-headers", 1)
    kafkabox.send("payments-headers", [(key, value, headers), (key, value)])
    with_headers, without = [
        {
            "headers": text(m.headers()),
            "value": m.value().decode(),
            "value_sha256": hashlib.sha256(m.value()).hexdigest(),
            "old_reader": e.old_reader(m.value()),
        }
        for m in kafkabox.records("payments-headers")
    ]
    return {"with_headers": with_headers, "without_headers": without}


def wrapped() -> dict[str, Any]:
    """S2: the context moved into the value, around the payload."""
    key, value, headers = payment("e1", "r1", 450, "pay-1.4")
    kafkabox.new_topic("payments-wrapped", 1)
    kafkabox.send("payments-wrapped", [(key, {"meta": e.columns(headers), "payload": value})])
    sent = kafkabox.records("payments-wrapped")[0].value()
    return {"value": sent.decode(), "old_reader": e.old_reader(sent)}


def forwarded() -> dict[str, Any]:
    """S4: a forwarder copies the first record and adds `producer` again."""
    first = kafkabox.records("payments")[0]
    kafkabox.new_topic("payments-forwarded", 1)
    again = [*first.headers(), ("producer", FORWARDER.encode())]
    kafkabox.send("payments-forwarded", [(first.key().decode(), json.loads(first.value()), again)])
    headers = kafkabox.records("payments-forwarded")[0].headers()
    values = [value.decode() for name, value in headers if name == "producer"]
    return {
        "headers": text(headers),
        "values": values,
        "first": values[0],
        "last": e.columns(headers)["producer"],
        "console": console("payments-forwarded", 1)[0],
    }


def crashes(conn: pg.Conn) -> dict[str, Any]:
    """S5: the loader stops after the database commit, then before it."""
    pg.script(conn, e.SQL / "001_schema.sql")
    kafkabox.new_topic("payments-crash", 1)
    kafkabox.send(
        "payments-crash",
        [payment("e10", "r10", 100, "pay-1.5"), payment("e11", "r11", 200, "pay-1.5")],
    )

    def stop() -> None:
        raise pg.Crash

    def case(before_database_commit: bool) -> dict[str, Any]:
        loader = Loader("payments-crash")
        message = loader.next()
        if before_database_commit:
            with suppress(pg.Crash):
                load(conn, message, before_commit=stop)
        else:
            load(conn, message)
        loader.consumer.close()  # stopped: the offset was never committed
        restarted = Loader("payments-crash")
        out: dict[str, Any] = {
            "committed_after_crash": restarted.committed(),
            "rows_after_crash": counts(conn),
        }
        message = restarted.next()
        out["read_again"] = load(conn, message)[:2]
        restarted.consumer.commit(message=message, asynchronous=False)
        out["rows_after_rerun"] = counts(conn)
        out["committed_after_rerun"] = restarted.committed()
        restarted.consumer.close()
        return out

    return {"after_database_commit": case(False), "before_database_commit": case(True)}


def capture(conn: pg.Conn) -> dict[str, Any]:
    s1, s2 = headers_and_value(), wrapped()
    pg.script(conn, e.SQL / "001_schema.sql")
    kafkabox.new_topic("payments", 1)
    kafkabox.send("payments", [payment(*d) for d in DELIVERIES])
    log = [
        {
            "offset": m.offset(),
            "key": m.key().decode(),
            "value": m.value().decode(),
            "headers": text(m.headers()),
        }
        for m in kafkabox.records("payments")
    ]
    first = deliver_all(conn)
    s6_rows = pg.query(conn, e.Q["resent_rows"], {"event_id": "e2"})
    with_at, without_at = pg.query(conn, e.Q["resent_distinct"], {"event_id": "e2"})[0]
    s3 = {
        "log": log,
        "console": console("payments", len(DELIVERIES)),
        "first": first,
        "again": deliver_all(conn),
    }
    s4 = forwarded()
    # S7: one more record, with no event_id header.
    kafkabox.send("payments", [payment(None, "r5", 700, "pay-1.5")])
    loader = Loader("payments", start=len(DELIVERIES))
    held = load(conn, loader.next())
    loader.consumer.close()
    s7 = {"step": held, "payment_rows": counts(conn)["payment"]}
    return {
        "kafka": kafkabox.versions(),
        "producer_config": kafkabox.PRODUCER,
        "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(e.SQL.glob("*.sql"))},
        "s1": s1,
        "s2": s2,
        "s3": s3,
        "s4": s4,
        "s5": crashes(conn),
        "s6": {
            "e2_rows": s6_rows,
            "distinct_with_ingested_at": with_at,
            "distinct_without_ingested_at": without_at,
        },
        "s7": s7,
        "estimate": e.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = OUT
    if mutate:
        assert CONDITION in e.Q["insert_payment"]
        e.Q["insert_payment"] = e.Q["insert_payment"].replace(CONDITION, "")
        out = pg.ROOT / "results" / "batch11" / "mutant-p13.json"
    with kafkabox.broker():
        return pg.server(capture, out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
