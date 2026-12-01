"""P16 ordering and batch packing: Kafka and PostgreSQL 16, plus labelled simulations.

Run as `uv run python scripts/capture_patterns.py p16`. Needs Docker. Writes
data/patterns/p16/captured/capture.json and removes both containers. `--mutate` drops the sequence
condition of the receiver and writes results/batch6/mutant-p16.json.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
import logging
import re
import subprocess
import sys
from functools import partial
from typing import Any

from sdde import kafkabox
from sdde import ordering as o
from sdde import pgcapture as pg
from sdde.capture.kafka import COMPOSE

OUT = pg.ROOT / "data" / "patterns" / "p16" / "captured" / "capture.json"
CONDITION = "WHERE t.seq < excluded.seq"
LOG_DIR = "/tmp/kafka-logs"  # this image's log.dirs
PARTITIONS = 3
# Three bikes, three events each, interleaved.
EVENTS: list[o.Event] = [
    (bike, seq, status)
    for seq, statuses in enumerate(
        (
            ("unlocked", "unlocked", "unlocked"),
            ("locked", "locked", "locked"),
            ("repair", "unlocked", "unlocked"),
        ),
        1,
    )
    for bike, status in zip(("b1", "b2", "b3"), statuses, strict=True)
]
# Sent one by one after the nine.
RESENDS: list[o.Event] = [
    ("b1", 1, "unlocked"),
    ("b1", 3, "repair"),
    ("b1", 3, "locked"),
    ("b1", 4, "retired"),
    ("b1", 2, "locked"),
]


def message(event: o.Event) -> tuple[str, dict[str, Any]]:
    return event[0], {"bike_id": event[0], "seq": event[1], "status": event[2]}


def log(topic: str, partitions: int = PARTITIONS) -> list[list[Any]]:
    """[partition, offset, bike, sequence, status] for every record in the log."""
    return [
        [partition, offset, key, value["seq"], value["status"]]
        for partition, offset, key, value in kafkabox.read(topic, partitions)
    ]


def dump(topic: str, partition: int) -> list[str]:
    """The broker's own record batches for one partition, as kafka-dump-log.sh prints them."""
    path = f"{LOG_DIR}/{topic}-{partition}/00000000000000000000.log"
    done = subprocess.run(
        [*COMPOSE, "exec", "-T", "kafka", "/opt/kafka/bin/kafka-dump-log.sh", "--files", path],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return [line for line in done.stdout.splitlines() if line.startswith("baseOffset:")]


def packed(topic: str, **settings: Any) -> dict[str, Any]:
    kafkabox.new_topic(topic, PARTITIONS)
    kafkabox.send(topic, [message(e) for e in EVENTS], **settings)
    lines = {str(p): dump(topic, p) for p in range(PARTITIONS)}
    batches = {
        p: [int(re.search(r"\bcount: (\d+)", line).group(1)) for line in found]  # type: ignore[union-attr]
        for p, found in lines.items()
        if found
    }
    return {"settings": settings, "batches": batches, "dump": lines}


def hole() -> dict[str, Any]:
    """Three records, one per batch; the second is larger than the topic accepts."""
    limit = {"max.message.bytes": "1000"}
    settings = {"batch.num.messages": 1, "message.max.bytes": 100_000}
    kafkabox.new_topic("hole", 1, limit)
    p = kafkabox.producer(**settings)
    deliveries: list[dict[str, Any]] = []

    def done(seq: int, error: Any, sent: Any) -> None:
        deliveries.append(
            {
                "seq": seq,
                "error": None if error is None else error.name(),
                "offset": sent.offset() if error is None else None,
            }
        )

    for seq, padding in ((1, 0), (2, 4_000), (3, 0)):
        value = f'{{"bike_id": "b1", "seq": {seq}, "status": "s", "note": "{"x" * padding}"}}'
        p.produce("hole", key="b1", value=value, on_delivery=partial(done, seq))
    unsent = p.flush(30)
    return {
        "topic_config": limit,
        "producer_settings": settings,
        "deliveries": sorted(deliveries, key=lambda d: d["seq"]),
        "unsent_after_flush": unsent,
        "log": [[offset, value["seq"]] for _, offset, _, value in kafkabox.read("hole")],
    }


class Lines(logging.Handler):
    """Keeps the producer's own log lines."""

    def __init__(self) -> None:
        super().__init__()
        self.lines: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.lines.append(record.getMessage())


def new_topic_trial(name: str, wait: bool) -> dict[str, Any]:
    """Send the nine events to a just-created topic and see what arrived."""
    kafkabox.new_topic(name, PARTITIONS, wait=wait)
    kept = Lines()
    logger = logging.getLogger(name)
    logger.addHandler(kept)
    logger.setLevel(logging.DEBUG)
    logger.propagate = False
    p = kafkabox.producer(**{"batch.num.messages": 1, "debug": "msg", "logger": logger})
    delivered: list[tuple[o.Event, Any]] = []  # (event, offset) of every report without an error

    def done(event: o.Event, error: Any, sent: Any) -> None:
        if error is None:
            delivered.append((event, sent.offset()))

    for event in EVENTS:
        key, value = message(event)
        p.produce(name, key=key, value=json.dumps(value), on_delivery=partial(done, event))
    p.flush(30)
    stored = {(r[2], r[3]) for r in log(name)}
    return {
        "waited_for_leader": wait,
        "reported_delivered": len(delivered),
        "reported_without_offset": sorted(list(e[:2]) for e, offset in delivered if offset is None),
        "in_log": len(stored),
        "lost": sorted(list(e[:2]) for e, _ in delivered if e[:2] not in stored),
        "producer_errors": [
            line[line.index("MessageSet") :] for line in kept.lines if "encountered error" in line
        ],
    }


def new_topic_trials() -> list[dict[str, Any]]:
    # Alternated, so the broker's age cannot tell the two conditions apart.
    return [new_topic_trial(f"new-{n}", n % 2 == 1) for n in range(20)]


def kafka_part() -> dict[str, Any]:
    kafkabox.new_topic("bike-events", PARTITIONS)
    kafkabox.send("bike-events", [message(e) for e in EVENTS])
    first = log("bike-events")
    for event in RESENDS:
        kafkabox.send("bike-events", [message(event)])
    return {
        "kafka": kafkabox.versions(),
        "producer_config": kafkabox.PRODUCER,
        "order": {"topic": "bike-events", "partitions": PARTITIONS, "records": first},
        "packing": {
            "one_per_batch": packed("pack-one", **{"batch.num.messages": 1}),
            "long_linger": packed("pack-linger", **{"linger.ms": 1000}),
        },
        "resend_log": log("bike-events"),
        "hole": hole(),
        "new_topic": new_topic_trials(),
    }


def receivers(conn: pg.Conn, records: list[list[Any]]) -> dict[str, Any]:
    """Both receivers read the same log, each partition in offset order."""
    pg.script(conn, o.SQL / "001_schema.sql")
    steps: list[list[Any]] = []
    for partition, offset, bike, seq, status in records:
        did = o.receive(conn, (bike, seq, status), ("bike-events", partition, offset))
        pg.query(conn, o.Q["apply_last_arrival"], {"bike_id": bike, "seq": seq, "status": status})
        steps.append([partition, offset, bike, seq, status, did])
    return {
        "steps": steps,
        "checked": pg.query(conn, o.Q["checked_rows"]),
        "last_wins": pg.query(conn, o.Q["last_rows"]),
        "held": pg.query(conn, o.Q["held_rows"]),
    }


def practice(conn: pg.Conn) -> dict[str, Any]:
    """Task 3: b1's naive arrival order through the real sequence check."""
    pg.script(conn, o.SQL / "001_schema.sql")
    _, stored = o.naive(o.OUTBOX, 4, {("b1", 1)})
    arrived = [e for e in stored if e[0] == "b1"]
    return {
        "checked_on_naive_arrival": {
            "steps": [
                [e[1], o.receive(conn, e, ("practice", 0, n))] for n, e in enumerate(arrived)
            ],
            "row": pg.query(conn, o.Q["checked_rows"]),
        },
        "next_only_on_naive_arrival": o.next_only(arrived),
    }


def simulation() -> dict[str, Any]:
    """Nothing here ran on an engine: pure functions over fixed inputs."""
    outbox_runs = {}
    for name, pack in (("naive", o.naive), ("one_per_key", o.one_per_key)):
        requests, stored = pack(o.OUTBOX, 4, {("b1", 1)})
        outbox_runs[name] = {"requests": requests, "stored": stored}
    clean, _ = o.one_per_key(o.OUTBOX, 4, set())
    # Idempotence off, two batches in flight: the first fails and is retried after the second.
    b1: list[o.Event] = [("b1", 1, "unlocked"), ("b1", 2, "locked"), ("b1", 3, "repair")]
    batches = [b1[:2], b1[2:]]
    arrived = batches[1] + batches[0]
    return {
        "captured": False,
        "outbox": o.OUTBOX,
        "request_size": 4,
        "fails_first": ["b1", 1],
        **outbox_runs,
        "one_per_key_without_failure": clean,
        "retry_swap": {"batches": batches, "log": arrived, "last_wins": o.last_wins(arrived)["b1"]},
    }


def capture(conn: pg.Conn, kafka: dict[str, Any]) -> dict[str, Any]:
    files = sorted(o.SQL.glob("*.sql"))
    out = {key: value for key, value in kafka.items() if key != "resend_log"}
    return out | {
        "sql": {p.name: p.read_text(encoding="utf-8") for p in files},
        "resend": receivers(conn, kafka["resend_log"]),
        "practice": practice(conn),
        "simulation": simulation(),
        "estimate": o.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = OUT
    if mutate:
        assert CONDITION in o.Q["apply_if_newer"]
        o.Q["apply_if_newer"] = o.Q["apply_if_newer"].replace(CONDITION + "\n", "")
        out = pg.ROOT / "results" / "batch6" / "mutant-p16.json"
    with kafkabox.broker():
        return pg.server(partial(capture, kafka=kafka_part()), out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
