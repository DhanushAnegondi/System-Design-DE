"""One real Kafka run: nine generated orders, a group of two, a killed member, both commit orders.

Each consumer is its own process (`python -m sdde.capture.kafka`), so killing it is a real crash: it
sends no leave-group request. The parent drives it one record and one commit at a time, and asks the
broker (kafka-consumer-groups.sh) what it knows after each step.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import csv
import hashlib
import json
import queue
import subprocess
import sys
import threading
import time
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path
from typing import Any

from confluent_kafka import Consumer, Producer, TopicPartition, libversion

ROOT = Path(__file__).resolve().parents[3]
INPUT = "data/orders/generated/orders.csv"
IMAGE = "apache/kafka:4.4.0@sha256:833b867a9585a141da455dc2b57431c65cbccb27f11c91f694444cca9f777e0f"
COMPOSE: tuple[str, ...] = (
    "docker",
    "compose",
    "--file",
    str(ROOT / "docker-compose.yml"),
    "--project-name",
    "sdde-kafka",
    "--profile",
    "kafka",
)
BOOTSTRAP = "127.0.0.1:59192"  # the host listener in docker-compose.yml
INSIDE = "localhost:19092"  # the listener for tools inside the container
TOPIC, PARTITIONS, ROWS = "orders", 3, 9
SESSION_MS = 6000  # the broker's default lowest session timeout, so a killed member is noticed soon
FIELDS = ("order_id", "customer_id", "amount", "currency", "status")


class CaptureError(Exception):
    """The run did not do what the capture is meant to show."""


# --- one consumer, in its own process -------------------------------------------------------------


def member(name: str, group: str) -> None:
    """Reads commands as JSON lines on stdin, answers each with one JSON line."""
    consumer = Consumer(
        {
            "bootstrap.servers": BOOTSTRAP,
            "group.id": group,
            "client.id": f"consumer-{name}",
            "enable.auto.commit": False,
            "auto.offset.reset": "earliest",
            "partition.assignment.strategy": "range",
            "session.timeout.ms": SESSION_MS,
            "heartbeat.interval.ms": 1000,
        }
    )

    def assigned(c: Any, partitions: list[TopicPartition]) -> None:
        c.assign(partitions)
        c.pause(partitions)  # nothing is read until the parent asks for it

    consumer.subscribe([TOPIC], on_assign=assigned)
    commands: queue.Queue[str] = queue.Queue()
    threading.Thread(target=lambda: [commands.put(line) for line in sys.stdin], daemon=True).start()

    def idle() -> None:
        if consumer.poll(0.1) is not None:
            raise CaptureError(f"consumer {name} was given a record it did not ask for")

    while True:
        try:
            command = json.loads(commands.get_nowait())
        except queue.Empty:
            idle()
            continue
        tp = TopicPartition(TOPIC, command["partition"])
        if command["cmd"] == "read":
            deadline = time.monotonic() + 30
            while tp.partition not in [a.partition for a in consumer.assignment()]:
                if time.monotonic() > deadline:
                    raise CaptureError(f"consumer {name} never got partition {tp.partition}")
                idle()
            consumer.resume([tp])
            message = None
            while message is None:
                if time.monotonic() > deadline:
                    raise CaptureError(f"no record from partition {tp.partition}")
                message = consumer.poll(0.1)
            consumer.pause([tp])
            if message.error():
                raise CaptureError(str(message.error()))
            value = message.value()
            assert value is not None
            answer = {"offset": message.offset(), "order_id": json.loads(value)["order_id"]}
        else:  # commit: the offset is the next one to read
            tp.offset = command["offset"]
            done = consumer.commit(offsets=[tp], asynchronous=False)
            if not done or done[0].error:
                raise CaptureError(f"commit failed: {done}")
            answer = {"offset": done[0].offset}
        print(json.dumps(answer), flush=True)


class Member:
    def __init__(self, name: str, group: str) -> None:
        self.name = name
        self.process = subprocess.Popen(
            [sys.executable, "-m", "sdde.capture.kafka", name, group],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )

    def ask(self, cmd: str, partition: int, offset: int = 0) -> dict[str, Any]:
        assert self.process.stdin and self.process.stdout
        self.process.stdin.write(
            json.dumps({"cmd": cmd, "partition": partition, "offset": offset}) + "\n"
        )
        self.process.stdin.flush()
        line = self.process.stdout.readline()
        if not line:
            raise CaptureError(f"consumer {self.name} stopped")
        return json.loads(line)

    def kill(self) -> None:
        self.process.kill()
        self.process.wait()


# --- the broker's own view ------------------------------------------------------------------------


def tool(name: str, *args: str) -> str:
    command = [*COMPOSE, "exec", "-T", "kafka", f"/opt/kafka/bin/{name}", *args]
    done = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    if done.returncode:
        raise CaptureError(f"{name} failed: {done.stderr.strip() or done.stdout.strip()}")
    return done.stdout


def describe(group: str) -> list[dict[str, Any]]:
    """kafka-consumer-groups.sh --describe: committed offset, log end, lag and owner."""
    text = tool(
        "kafka-consumer-groups.sh", "--bootstrap-server", INSIDE, "--describe", "--group", group
    )
    lines = [line.split() for line in text.splitlines() if line.strip()]
    header = next((line for line in lines if line[0] == "GROUP"), None)
    if not header:
        return []
    rows: list[dict[str, Any]] = []
    for line in lines:
        row = dict(zip(header, line, strict=False))
        if row.get("GROUP") != group:
            continue
        offset: dict[str, int | None] = {
            key: None if row[key] == "-" else int(row[key])
            for key in ("CURRENT-OFFSET", "LOG-END-OFFSET", "LAG")
        }
        client = row.get("CLIENT-ID", "-")
        rows.append(
            {
                "partition": int(row["PARTITION"]),
                "committed": offset["CURRENT-OFFSET"],
                "log_end": offset["LOG-END-OFFSET"],
                "lag": offset["LAG"],
                "member": None if client == "-" else client.removeprefix("consumer-"),
            }
        )
    return sorted(rows, key=lambda r: r["partition"])


def await_owners(group: str, owners: list[str]) -> list[dict[str, Any]]:
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        rows = describe(group)
        if [r["member"] for r in rows] == owners:
            return rows
    raise CaptureError(f"group {group} never reached owners {owners}")


# --- the two runs ---------------------------------------------------------------------------------


def produce(orders: list[dict[str, str]]) -> list[dict[str, Any]]:
    """Send each order keyed by customer id; the broker's answer gives its partition and offset."""
    # murmur2_random is the hash Java's default partitioner applies to the key.
    producer = Producer({"bootstrap.servers": BOOTSTRAP, "partitioner": "murmur2_random"})
    placed: list[dict[str, Any]] = []
    for order in orders:
        answer: list[tuple[Any, Any]] = []
        producer.produce(
            TOPIC,
            key=order["customer_id"],
            value=json.dumps(order),
            on_delivery=lambda error, message, out=answer: out.append((error, message)),
        )
        producer.flush(30)
        if not answer or answer[0][0]:
            raise CaptureError(f"{order['order_id']} was not delivered: {answer}")
        message = answer[0][1]
        placed.append({**order, "partition": message.partition(), "offset": message.offset()})
    return placed


def scenario(group: str, commit_first: bool) -> dict[str, Any]:
    events: list[dict[str, Any]] = []
    broker: dict[str, list[dict[str, Any]]] = {}
    members = {name: Member(name, group) for name in ("a", "b")}

    def log(
        step: str, who: str, op: str, partition: int, offset: int, order: str | None = None
    ) -> None:
        event = {"step": step, "member": who, "op": op, "partition": partition, "offset": offset}
        events.append(event | ({"order_id": order} if order else {}))

    def read(step: str, who: str, partition: int) -> dict[str, Any]:
        record = members[who].ask("read", partition)
        log(step, who, "read", partition, record["offset"], record["order_id"])
        return record

    def process(step: str, who: str, partition: int, record: dict[str, Any]) -> None:
        log(step, who, "process", partition, record["offset"], record["order_id"])

    def commit(step: str, who: str, partition: int, offset: int) -> None:
        saved = members[who].ask("commit", partition, offset)["offset"]
        log(step, who, "commit", partition, saved)

    try:
        before = await_owners(group, ["a", "a", "b"])
        first = [("a", 0), ("a", 1), ("b", 2)]
        records = [read("read", who, p) for who, p in first]
        for (who, p), record in zip(first, records, strict=True):
            process("read", who, p, record)
        broker["read"] = describe(group)
        for (who, p), record in zip(first, records, strict=True):
            commit("commit", who, p, record["offset"] + 1)
        broker["commit"] = describe(group)

        # The record the crash happens around: partition 1, owned by A.
        step = "loss" if commit_first else "commit"
        record = read(step, "a", 1)
        if commit_first:
            commit(step, "a", 1, record["offset"] + 1)
        else:
            process(step, "a", 1, record)
        broker["before_kill"] = describe(group)

        members["a"].kill()
        step = "loss" if commit_first else "rebalance"
        log(step, "a", "kill", 1, record["offset"])
        broker["rebalance"] = await_owners(group, ["b", "b", "b"])

        step = "loss" if commit_first else "replay"
        record = read(step, "b", 1)
        process(step, "b", 1, record)
        commit(step, "b", 1, record["offset"] + 1)
        broker["replay"] = describe(group)

        # B drains the rest, so the log shows every record that was ever processed.
        for row in broker["replay"]:
            for _ in range(row["log_end"] - (row["committed"] or 0)):
                record = read("drain", "b", row["partition"])
                process("drain", "b", row["partition"], record)
                commit("drain", "b", row["partition"], record["offset"] + 1)
        broker["end"] = describe(group)
    finally:
        for m in members.values():
            m.kill()

    def owners(rows: list[dict[str, Any]]) -> dict[str, list[int]]:
        return {
            who: [r["partition"] for r in rows if r["member"] == who]
            for who in sorted({str(r["member"]) for r in rows})
        }

    return {
        "group": group,
        "assignments": {"before": owners(before), "after": owners(broker["rebalance"])},
        "events": events,
        "broker": broker,
    }


# --- the files ------------------------------------------------------------------------------------


def trace(run: dict[str, Any]) -> dict[str, Any]:
    """The player's steps, each sentence built from what the run recorded."""
    orders = run["orders"]
    after = run["runs"]["process_then_commit"]
    first = run["runs"]["commit_then_process"]

    def events(source: dict[str, Any], step: str, op: str, who: str) -> list[dict[str, Any]]:
        return [e for e in source["events"] if (e["step"], e["op"], e["member"]) == (step, op, who)]

    at = {(o["partition"], o["offset"]): o["order_id"] for o in orders}
    counts = [sum(o["partition"] == p for o in orders) for p in range(PARTITIONS)]
    a_read = " and ".join(e["order_id"] for e in events(after, "read", "read", "a"))
    b_read = " and ".join(e["order_id"] for e in events(after, "read", "read", "b"))
    pending = events(after, "commit", "process", "a")[0]
    repeated = events(after, "replay", "process", "b")[0]
    skipped = events(first, "loss", "read", "a")[0]
    resumed = events(first, "loss", "process", "b")[0]
    saved = after["broker"]["before_kill"][pending["partition"]]  # rows are in partition order
    rest = [len(events(each, "drain", "process", "b")) for each in (after, first)]
    lags = [", ".join(str(r["lag"]) for r in each["broker"]["end"]) for each in (after, first)]
    key = next(o["customer_id"] for o in orders if o["partition"] == 0)
    same = sum(o["customer_id"] == key for o in orders)
    steps = [
        (
            "append",
            "Orders are appended to partitions",
            f"The producer sends {len(orders)} orders keyed by customer id. All {same} orders of"
            f" {key} went to partition 0. The partitions hold {', '.join(map(str, counts))}"
            " orders, and each counts its offsets from 0.",
            ["kafka--producer-default-partitioner", "kafka--partition-read-order"],
        ),
        (
            "assign",
            "Two consumers share the group",
            "The broker reports partitions 0 and 1 on consumer A and partition 2 on consumer B."
            " The group has no saved offset, so it starts at the earliest record.",
            [
                "kafka--consumer-group-one-consumer-per-partition",
                "kafka--consumer-auto-offset-reset",
            ],
        ),
        (
            "read",
            "Read and process",
            f"A processes {a_read}; B processes {b_read}. Each position moves to 1. Nothing is"
            " committed, so the broker reports no offset for the group.",
            ["kafka--consumer-offset-position"],
        ),
        (
            "commit",
            "Commit, then keep working",
            f"Both commit offset 1 by hand. Then A processes {pending['order_id']}"
            f" (partition {pending['partition']}, offset {pending['offset']}) and does not"
            f" commit it: the broker still reports {saved['committed']}, lag {saved['lag']}.",
            ["kafka--consumer-offset-position", "kafka--consumer-commit-order-semantics"],
        ),
        (
            "rebalance",
            "A consumer dies",
            "Consumer A is killed and sends no more heartbeats. After the session timeout,"
            f" configured as {SESSION_MS // 1000} seconds for this run, the group moves partitions 0 and 1 to B, which starts from the committed"
            " offsets.",
            [
                "kafka--consumer-session-timeout",
                "kafka--consumer-commit-order-semantics",
            ],
        ),
        (
            "replay",
            "The uncommitted order is delivered again",
            f"B reads {repeated['order_id']} at offset {repeated['offset']} and processes it a"
            " second time. Processing before committing repeats work after a crash.",
            ["kafka--consumer-commit-order-semantics", "kafka--delivery-semantics-definitions"],
        ),
        (
            "drain",
            "B drains the topic",
            f"B reads the other {rest[0]} records, committing after each one. The broker then"
            f" reports lag {lags[0]} on partitions 0, 1 and 2.",
            ["kafka--consumer-offset-position"],
        ),
        (
            "loss",
            "A separate group commits first",
            "This is a separate run with a second consumer group, not a recovery of the first. A"
            f" reads {skipped['order_id']} and commits offset {skipped['offset'] + 1} before"
            " processing it.",
            ["kafka--consumer-commit-before-process"],
        ),
        (
            "takeover",
            "B takes over at the saved offset",
            f"A is killed before processing {skipped['order_id']}. The group moves partitions 0"
            f" and 1 to B, which starts partition 1 at offset {resumed['offset']}.",
            ["kafka--consumer-session-timeout", "kafka--consumer-offset-position"],
        ),
        (
            "skip",
            "The order is skipped by this group",
            f"B processes {at[(1, resumed['offset'])]} at offset {resumed['offset']}, then commits"
            f" {resumed['offset'] + 1}. {skipped['order_id']} stays in the log, skipped by this"
            " group.",
            ["kafka--consumer-commit-before-process"],
        ),
        (
            "drain-first",
            "Lag reaches zero, one order short",
            f"B reads the other {rest[1]} records. The broker reports lag {lags[1]}, yet this group"
            f" never processed {skipped['order_id']}.",
            ["kafka--consumer-commit-before-process"],
        ),
    ]
    empty: dict[str, Any] = {"files": {}, "pointers": {}, "rows": {}}
    return {
        "schema": "sdde.trace/1",
        "id": "kafka-group",
        "case": "orders",
        "title": "Kafka partition logs",
        "engine": run["engine"],
        "captured": run["captured"],
        "phases": [{"id": "layout", "label": "Group"}],
        "initial": empty,
        "steps": [
            {
                "id": step,
                "index": index,
                "phase": "layout",
                "title": title,
                "caption": caption,
                "cards": cards,
                "diff": {"files": [], "pointers": [], "rows": []},
            }
            for index, (step, title, caption, cards) in enumerate(steps)
        ],
        "final": empty,
    }


def capture() -> dict[str, Any]:
    """Needs the broker of docker-compose.yml running and empty."""
    source = (ROOT / INPUT).read_bytes()
    rows = list(csv.DictReader(source.decode("utf-8").splitlines()))[:ROWS]
    broker_version = tool("kafka-topics.sh", "--version").split()[0]
    tool(
        "kafka-topics.sh",
        *("--bootstrap-server", INSIDE, "--create", "--topic", TOPIC),
        *("--partitions", str(PARTITIONS), "--replication-factor", "1"),
    )
    orders = produce([{k: row[k] for k in FIELDS} for row in rows])
    runs = {
        "process_then_commit": scenario("billing", commit_first=False),
        "commit_then_process": scenario("billing-commit-first", commit_first=True),
    }
    return {
        "engine": [
            {"name": "apache/kafka", "version": broker_version},
            {"name": "confluent-kafka", "version": version("confluent-kafka")},
            {"name": "librdkafka", "version": libversion()[0]},
        ],
        "image": IMAGE,
        "captured": {
            "at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "script": "scripts/capture_kafka.py",
            "command": "make capture-kafka",
            "inputs": [INPUT],
            "sha256": {INPUT: hashlib.sha256(source).hexdigest()},
        },
        "topic": {"name": TOPIC, "partitions": PARTITIONS, "partitioner": "murmur2_random"},
        "group": {
            "enable_auto_commit": False,
            "auto_offset_reset": "earliest",
            "assignor": "range",
            "session_timeout_ms": SESSION_MS,
        },
        "orders": orders,
        "runs": runs,
    }


def write(run: dict[str, Any], out: Path) -> None:
    files = {out / "kafka.json": run, out / "traces" / "kafka-group.json": trace(run)}
    for path, value in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes((json.dumps(value, indent=1) + "\n").encode("utf-8"))


if __name__ == "__main__":
    member(*sys.argv[1:])
