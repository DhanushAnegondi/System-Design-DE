"""One real CDC run: Postgres, Debezium, Kafka and a keyed upsert sink, over three generated orders.

Snapshot, an update, a delete, a stopped connector, then a worker killed before it saved its offset.
Everything recorded is read back: topic records from the broker, rows and the replication slot from
Postgres.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import csv
import hashlib
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path
from typing import Any, LiteralString, cast

import psycopg
from confluent_kafka import Consumer, TopicPartition
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[3]
INPUTS = ("data/orders/generated/orders.csv", "data/orders/generated/order_changes.csv")
SQL = ROOT / "sql" / "cdc-wal-debezium"
KEYS = ("ord_4821", "ord_4822", "ord_4823")
IMAGES = (
    "postgres:19@sha256:aaa10f7ba7328b4a221a6c3184d83eef885bd16bf1f6de864757863156b0a4d1",
    "apache/kafka:4.4.0@sha256:833b867a9585a141da455dc2b57431c65cbccb27f11c91f694444cca9f777e0f",
    "quay.io/debezium/connect:3.7.0.Final"
    "@sha256:b9b983eda59570c526ddffa86ff73e56c53180d2676158ba5a5184cfd1b59a79",
)
COMPOSE: tuple[str, ...] = (
    "docker",
    "compose",
    "--file",
    str(ROOT / "docker-compose.yml"),
    "--project-name",
    "sdde-cdc",
    "--profile",
    "cdc",
)
SERVICES = ("cdc-postgres", "cdc-kafka", "cdc-connect")
# The host ports and listeners in docker-compose.yml.
DSN = "host=127.0.0.1 port=55434 user=sdde dbname=sdde"
BOOTSTRAP = "127.0.0.1:59193"
REST = "http://127.0.0.1:58083"
NAME, SLOT, TOPIC = "cdc-orders", "cdc_orders", "cdc.public.orders"
FLUSH_MS, HELD_FLUSH_MS = 1000, 600_000
CONFIG = {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "cdc-postgres",
    "database.port": "5432",
    "database.user": "sdde",
    "database.password": "unused-trust-auth",
    "database.dbname": "sdde",
    "topic.prefix": "cdc",
    "table.include.list": "public.orders",
    "plugin.name": "pgoutput",
    "slot.name": SLOT,
    "publication.autocreate.mode": "filtered",
    "snapshot.mode": "initial",
    "decimal.handling.mode": "string",
    "tombstones.on.delete": "true",
}


class CaptureError(Exception):
    """The run did not do what the capture is meant to show."""


def compose(*args: str, flush_ms: int = FLUSH_MS) -> None:
    env = os.environ | {"CDC_FLUSH_MS": str(flush_ms)}
    if subprocess.run([*COMPOSE, *args], env=env).returncode:
        raise CaptureError(f"docker compose {' '.join(args)} failed")


def rest(method: str, path: str, body: Any = None) -> Any:
    request = urllib.request.Request(
        REST + path,
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:  # first validation is slow
            text = response.read()
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")
        raise CaptureError(f"{method} {path}: {exc.code} {detail}") from exc
    return json.loads(text) if text else None


def await_state(state: str) -> str:
    """Wait for the connector, and its task when it runs, to report `state`."""
    deadline = time.monotonic() + 120
    status: Any = None
    while time.monotonic() < deadline:
        try:
            status = rest("GET", f"/connectors/{NAME}/status")
        except (OSError, CaptureError):  # the worker is starting, or has no status yet
            pass
        else:
            tasks = [t["state"] for t in status["tasks"]]
            wanted = [] if state == "STOPPED" else [state]
            if status["connector"]["state"] == state and tasks == wanted:
                return state
        time.sleep(1)
    raise CaptureError(f"connector never reached {state}: {status}")


def position(text: str) -> int:
    """A pg_lsn written as high/low hexadecimal, as a byte position."""
    high, low = text.split("/")
    return (int(high, 16) << 32) + int(low, 16)


def lsn_text(value: int) -> str:
    return f"{value >> 32:X}/{value & 0xFFFFFFFF:08X}"  # as Postgres 19 prints a pg_lsn


class Source:
    def __init__(self) -> None:
        self.db = psycopg.Connection[dict[str, Any]].connect(
            DSN, autocommit=True, row_factory=dict_row
        )

    def run(self, name: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        text = cast("LiteralString", (SQL / f"{name}.sql").read_text("utf-8"))
        cursor = self.db.execute(text, params)
        return cursor.fetchall() if cursor.description else []

    def slot(self) -> dict[str, Any]:
        rows = self.run("slot", {"slot": SLOT})
        if not rows:
            raise CaptureError(f"no replication slot {SLOT}")
        return rows[0]

    def await_slot(self, done: Callable[[dict[str, Any]], bool]) -> dict[str, Any]:
        """The first reading that satisfies `done`, within 30 s."""
        deadline = time.monotonic() + 30
        while not done(reading := self.slot()):
            if time.monotonic() >= deadline:
                raise CaptureError(f"the replication slot never got there: {reading}")
            time.sleep(0.5)
        return reading


def record(offset: int, key: bytes, value: bytes | None) -> dict[str, Any]:
    order_id = json.loads(key)["order_id"]
    if value is None:
        return {"offset": offset, "op": "null", "id": order_id}
    event = json.loads(value)
    row = event["before" if event["op"] == "d" else "after"]
    return {
        "offset": offset,
        "op": event["op"],
        "lsn": lsn_text(event["source"]["lsn"]),
        "row": {
            "id": row["order_id"],
            "customer": row["customer_id"],
            "amount": row["amount"],
            "currency": row["currency"],
            "status": row["status"],
        },
    }


class Topic:
    def __init__(self) -> None:
        self.consumer = Consumer(
            {"bootstrap.servers": BOOTSTRAP, "group.id": "cdc-sink", "enable.auto.commit": False}
        )
        self.consumer.assign([TopicPartition(TOPIC, 0, 0)])

    def read(self, expected: int, quiet: float = 8) -> list[dict[str, Any]]:
        """New records until `expected` have come and none follows for `quiet` seconds."""
        found: list[dict[str, Any]] = []
        deadline = time.monotonic() + 180
        last = time.monotonic()
        while time.monotonic() < deadline:
            message = self.consumer.poll(0.2)
            if message is None:
                if len(found) >= expected and time.monotonic() - last > quiet:
                    break
                continue
            if error := message.error():
                raise CaptureError(str(error))
            key, offset = message.key(), message.offset()
            assert key is not None and offset is not None
            found.append(record(offset, key, message.value()))
            last = time.monotonic()
        if len(found) < expected:
            raise CaptureError(f"expected {expected} records, got {found}")
        return found


def apply(source: Source, records: list[dict[str, Any]]) -> None:
    """The sink: upsert on the order id, delete on a delete event, nothing to do for a tombstone."""
    for item in records:
        if item["op"] == "null":
            continue
        row = item["row"]
        if item["op"] == "d":
            source.run("sink_delete", {"order_id": row["id"]})
        else:
            source.run(
                "sink_upsert",
                {"order_id": row["id"], "customer_id": row["customer"]}
                | {k: row[k] for k in ("amount", "currency", "status")},
            )


def orders() -> tuple[list[dict[str, str]], dict[str, list[str]]]:
    """The three generated orders and each one's status history."""

    def rows(path: str) -> list[dict[str, str]]:
        return list(csv.DictReader((ROOT / path).read_text("utf-8").splitlines()))

    by_id = {r["order_id"]: r for r in rows(INPUTS[0])}
    history: dict[str, list[str]] = {key: [] for key in KEYS}
    for change in rows(INPUTS[1]):
        if change["order_id"] in history:
            history[change["order_id"]].append(change["status"])
    fields = ("order_id", "customer_id", "amount", "currency")
    return [
        {f: by_id[key][f] for f in fields} | {"status": history[key][0]} for key in KEYS
    ], history


def scenario(source: Source) -> dict[str, Any]:
    """Needs the three services of docker-compose.yml running and empty."""
    initial, history = orders()
    first, gone, third = KEYS
    source.run("setup")
    for order in initial:
        source.run("insert", order)
    initial_rows = source.run("source_rows")
    kafka_topics("--create", "--topic", TOPIC, "--partitions", "1", "--replication-factor", "1")
    topic = Topic()
    steps: list[dict[str, Any]] = []

    def step(name: str, records: list[dict[str, Any]], slot: dict[str, Any], **more: Any) -> None:
        apply(source, records)
        steps.append(
            {
                "id": name,
                "records": records,
                "source": source.run("source_rows"),
                "sink": source.run("sink_rows"),
                "slot": slot,
                **more,
            }
        )

    def confirmed(records: list[dict[str, Any]]) -> dict[str, Any]:
        end = max(position(r["lsn"]) for r in records if "lsn" in r)
        return source.await_slot(lambda s: position(s["confirmed_flush_lsn"]) >= end)

    rest("POST", "/connectors", {"name": NAME, "config": CONFIG})
    await_state("RUNNING")
    records = topic.read(3)
    step("snapshot", records, confirmed(records))

    source.run("update", {"order_id": first, "status": history[first][1]})
    records = topic.read(1)
    step("update", records, confirmed(records))

    source.run("delete", {"order_id": gone})
    records = topic.read(2)
    step("delete", records, source.slot())  # sampled: the slot may still be behind the delete

    rest("PUT", f"/connectors/{NAME}/stop")
    state = await_state("STOPPED")
    before = source.await_slot(lambda s: not s["active"])
    source.run("update", {"order_id": first, "status": history[first][2]})
    source.run("update", {"order_id": third, "status": history[third][1]})
    after = source.slot()
    step("stop", [], after, slot_before_writes=before, connector_state=state)

    # The same worker, saving offsets rarely, so the kill lands between publishing and saving.
    print("capture-cdc: recreating Connect with a long offset flush interval", flush=True)
    compose(
        *("up", "--detach", "--wait", "--force-recreate", "--no-deps", "cdc-connect"),
        flush_ms=HELD_FLUSH_MS,
    )
    rest("PUT", f"/connectors/{NAME}/resume")
    await_state("RUNNING")
    backlog = topic.read(2)
    compose("kill", "cdc-connect", flush_ms=HELD_FLUSH_MS)
    step("crash", backlog, source.await_slot(lambda s: not s["active"]))

    # A replacement worker: after a kill, `start` and `up` can still see the old one as running.
    compose(
        *("up", "--detach", "--wait", "--force-recreate", "--no-deps", "cdc-connect"),
        flush_ms=HELD_FLUSH_MS,
    )
    await_state("RUNNING")
    records = topic.read(len(backlog), quiet=20)
    if [(r["lsn"], r["row"]) for r in records] != [(r["lsn"], r["row"]) for r in backlog]:
        raise CaptureError(f"not the crash batch delivered again: {records}")
    unsaved = source.slot()
    rest("PUT", f"/connectors/{NAME}/stop")  # a graceful stop saves the offset
    await_state("STOPPED")
    step("redeliver", records, confirmed(records), slot_before_stop=unsaved)
    topic.consumer.close()
    return {"initial": initial_rows, "steps": steps}


def kafka_topics(*args: str) -> str:
    command = [*COMPOSE, "exec", "-T", "cdc-kafka", "/opt/kafka/bin/kafka-topics.sh", *args]
    if "--version" not in args:
        command += ["--bootstrap-server", "localhost:19092"]
    done = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    if done.returncode:
        raise CaptureError(f"kafka-topics.sh failed: {done.stderr.strip() or done.stdout.strip()}")
    return done.stdout


def trace(run: dict[str, Any]) -> dict[str, Any]:
    """The player's steps, each sentence built from what the run recorded."""
    steps = {s["id"]: s for s in run["steps"]}

    def offsets(name: str) -> str:
        found = [str(r["offset"]) for r in steps[name]["records"]]
        return " and ".join([", ".join(found[:-1]), found[-1]] if len(found) > 1 else found)

    snapshot, update, stop = steps["snapshot"], steps["update"], steps["stop"]
    delete = steps["delete"]["records"][0]
    crash, again = steps["crash"], steps["redeliver"]
    before, after = stop["slot_before_writes"], stop["slot"]
    texts = [
        (
            "snapshot",
            "Copy the initial snapshot",
            f"Debezium reads {len(snapshot['records'])} orders at LSN"
            f" {snapshot['records'][0]['lsn']} into offsets {offsets('snapshot')}. The sink"
            " upserts each row by order id.",
            ["debezium--postgres-initial-snapshot-then-stream"],
        ),
        (
            "update",
            "Stream a committed update",
            f"Order 4821 is paid at LSN {update['records'][0]['lsn']}. It lands at offset"
            f" {offsets('update')} and the sink replaces the row. The slot confirms"
            f" {update['slot']['confirmed_flush_lsn']}.",
            ["postgres--logical-decoding-wal", "debezium--postgres-row-level-changes"],
        ),
        (
            "delete",
            "Send a delete and a tombstone",
            f"One DELETE at LSN {delete['lsn']} becomes two records, offsets {offsets('delete')}:"
            " the delete event, then the same key with a null value. The sink removes order 4822."
            f" The slot still confirms {steps['delete']['slot']['confirmed_flush_lsn']}.",
            ["debezium--postgres-delete-event-after-null", "debezium--postgres-tombstone-event"],
        ),
        (
            "stop",
            "WAL is retained while Debezium is stopped",
            f"Two orders change at the source. The slot is inactive and stays at"
            f" {after['confirmed_flush_lsn']}. Retained WAL goes from"
            f" {before['retained_bytes']:,} to {after['retained_bytes']:,} bytes.",
            ["postgres--replication-slot-retains-wal"],
        ),
        (
            "crash",
            "Resume, then crash before the offset is saved",
            f"Debezium publishes both changes at offsets {offsets('crash')} and the sink applies"
            f" them. The worker is killed before it saves its offset; the slot still confirms"
            f" {crash['slot']['confirmed_flush_lsn']}.",
            ["debezium--postgres-restart-resumes-wal", "debezium--postgres-crash-duplicate-events"],
        ),
        (
            "redeliver",
            "Both changes are delivered again",
            f"After the restart the same two LSNs appear again at offsets {offsets('redeliver')}."
            " The upsert leaves the same rows. A graceful stop then saves the offset and the slot"
            f" confirms {again['slot']['confirmed_flush_lsn']}.",
            [
                "debezium--postgres-crash-duplicate-events",
                "postgres--on-conflict-alternative-action",
            ],
        ),
    ]
    empty: dict[str, Any] = {"files": {}, "pointers": {}, "rows": {}}
    return {
        "schema": "sdde.trace/1",
        "id": NAME,
        "case": "orders",
        "title": "CDC from WAL to sink",
        "engine": run["engine"],
        "captured": run["captured"],
        "phases": [{"id": "layout", "label": "Pipeline"}],
        "initial": empty,
        "steps": [
            {
                "id": name,
                "index": index,
                "phase": "layout",
                "title": title,
                "caption": caption,
                "cards": cards,
                "diff": {"files": [], "pointers": [], "rows": []},
            }
            for index, (name, title, caption, cards) in enumerate(texts)
        ],
        "final": empty,
    }


def capture() -> dict[str, Any]:
    source = Source()
    plugins = rest("GET", "/connector-plugins")
    debezium = next(p["version"] for p in plugins if p["class"] == CONFIG["connector.class"])
    server = source.db.execute("SHOW server_version").fetchone()
    assert server
    engine = [
        {"name": "postgres", "version": str(server["server_version"]).split()[0]},
        {"name": "debezium", "version": debezium},
        {"name": "apache/kafka", "version": kafka_topics("--version").split()[0]},
        {"name": "confluent-kafka", "version": version("confluent-kafka")},
    ]
    result = scenario(source)
    source.db.close()
    return {
        "engine": engine,
        "images": list(IMAGES),
        "captured": {
            "at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "script": "scripts/capture_cdc.py",
            "command": "make capture-cdc",
            "inputs": list(INPUTS),
            "sha256": {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in INPUTS},
        },
        "connector": CONFIG,
        "offset_flush_ms": {"until_stop": FLUSH_MS, "crash_run": HELD_FLUSH_MS},
        **result,
    }


def write(run: dict[str, Any], out: Path) -> None:
    files = {out / "cdc.json": run, out / "traces" / f"{NAME}.json": trace(run)}
    for path, value in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes((json.dumps(value, indent=1) + "\n").encode("utf-8"))
