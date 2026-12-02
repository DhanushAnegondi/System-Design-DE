"""P10 transactional writes: the night bill on PostgreSQL 16 and the transactions on Kafka 4.4."""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false, reportPrivateImportUsage=false

import hashlib
import json
import time
from typing import Any

from confluent_kafka import Consumer, IsolationLevel, KafkaError, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, OffsetSpec

from sdde import kafkabox
from sdde import pgcapture as pg
from sdde.capture.kafka import BOOTSTRAP

SQL = pg.ROOT / "sql" / "patterns" / "p10"
Q = pg.steps(SQL / "steps.sql")
NIGHT = "2026-11-26"
# Made-up rides; the practice values, in cents.
CHARGES = [
    {"charge_id": c, "night": NIGHT, "ride_id": r, "amount_cents": a}
    for c, r, a in (("c1", "r1", 200), ("c2", "r2", 350), ("c3", "r3", 150))
]
LEVELS = ("read_committed", "read_uncommitted")
Charges = list[dict[str, Any]]


def rows(conn: pg.Conn, name: str, **params: Any) -> list[list[Any]]:
    return pg.query(conn, Q[name], params or None)


def counts(conn: pg.Conn) -> dict[str, int]:
    return dict(zip(("charges", "night_total", "bill_run"), rows(conn, "counts")[0], strict=True))


def write(conn: pg.Conn, charges: Charges) -> None:
    """The charges and their total; the caller decides what the transaction is."""
    for charge in charges:
        rows(conn, "insert_charge", **charge)
    total = sum(c["amount_cents"] for c in charges)
    rows(conn, "insert_total", night=NIGHT, total_cents=total, charges=len(charges))


def bill_keyed(conn: pg.Conn, charges: Charges) -> str:
    """In the caller's transaction: the run record first, keyed by night, with the input hash."""
    digest = hashlib.sha256(json.dumps(charges, sort_keys=True).encode()).hexdigest()
    if rows(conn, "record_run", night=NIGHT, input_hash=digest):
        write(conn, charges)
        return "billed"
    return "already billed" if rows(conn, "stored_hash", night=NIGHT) == [[digest]] else "refused"


def bill(conn: pg.Conn, charges: Charges) -> str:
    with conn.transaction():
        return bill_keyed(conn, charges)


# --- Kafka: one partition per topic ---------------------------------------------------------------


def producer(transactional_id: str) -> Producer:
    out = kafkabox.producer(**{"transactional.id": transactional_id})
    out.init_transactions(120)  # a fresh broker can take over 30 s to have a coordinator
    return out


def send(p: Producer, topic: str, *values: str) -> None:
    """Produce and flush, so the records are in the log before any commit or abort."""
    for value in values:
        p.produce(topic, value=value.encode())
    if p.flush(30):
        raise RuntimeError(f"records to {topic} were not delivered")


def end(admin: AdminClient, topic: str, level: IsolationLevel) -> int:
    futures = admin.list_offsets(
        {TopicPartition(topic, 0): OffsetSpec.latest()},  # pyright: ignore[reportArgumentType]
        isolation_level=level,
        request_timeout=30,
    )
    return next(iter(futures.values())).result(timeout=30).offset


def settle(topic: str) -> None:
    """Wait for the commit or abort marker: the last stable offset reaches the end of the log."""
    admin = AdminClient({"bootstrap.servers": BOOTSTRAP})
    deadline = time.monotonic() + 30
    while end(admin, topic, IsolationLevel.READ_COMMITTED) != end(
        admin, topic, IsolationLevel.READ_UNCOMMITTED
    ):
        if time.monotonic() > deadline:
            raise RuntimeError(f"{topic} still has an open transaction")
        time.sleep(0.1)


def consumer(group: str, level: str) -> Consumer:
    return Consumer(
        {
            "bootstrap.servers": BOOTSTRAP,
            "group.id": group,
            "isolation.level": level,  # librdkafka's default differs from the Java consumer's
            "enable.auto.commit": False,
            "auto.offset.reset": "earliest",
            "enable.partition.eof": True,
        }
    )


def next_record(c: Consumer) -> tuple[str, int] | None:
    """The next (value, offset), or None at the end of the partition. No answer is an error."""
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        message = c.poll(1)
        if message is None:
            continue
        if error := message.error():
            if error.code() == KafkaError._PARTITION_EOF:
                return None
            raise RuntimeError(str(error))
        value, offset = message.value(), message.offset()
        assert value is not None and offset is not None
        return value.decode(), offset
    raise RuntimeError("the consumer reached neither a record nor the end of the partition")


def read(topic: str, level: str) -> list[list[Any]]:
    """The records a consumer of this level is given from offset 0, as [offset, value]."""
    c = consumer(f"read-{topic}-{level}", level)
    out: list[list[Any]] = []
    try:
        c.assign([TopicPartition(topic, 0, 0)])
        while record := next_record(c):
            out.append([record[1], record[0]])
    finally:
        c.close()
    return out


def values(topic: str, level: str) -> list[str]:
    return [value for _, value in read(topic, level)]


def committed(c: Consumer) -> int:
    return c.committed(c.assignment(), timeout=30)[0].offset


def estimate() -> dict[str, int]:
    """Assumed: 1,000,000 charges written at 20,000 rows a second."""
    return {"open_seconds": 1_000_000 // 20_000}
