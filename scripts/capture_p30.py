"""P30 stalled flows on one Kafka broker and PostgreSQL 16, at stated clock times.

Run as `uv run python scripts/capture_patterns.py p30`. Needs Docker. Writes
data/patterns/p30/captured/capture.json and removes both containers. `--mutate` builds the station
check from the events table instead of the station list: results/batch7/mutant-p30.json.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
import sys
from datetime import datetime
from functools import partial
from typing import Any

from confluent_kafka import TIMESTAMP_CREATE_TIME, Consumer, TopicPartition

from sdde import kafkabox, stalls
from sdde import pgcapture as pg
from sdde.capture.kafka import BOOTSTRAP, INSIDE, describe, tool

OUT = pg.ROOT / "data" / "patterns" / "p30" / "captured" / "capture.json"
TOPIC_CONFIG = {"retention.ms": "-1", "message.timestamp.type": "CreateTime"}
FROM_EVENTS = """SELECT station_id, max(event_at)::text,
    extract(EPOCH FROM %(now)s::timestamptz - max(event_at))::int
FROM stalls.dock_events GROUP BY station_id ORDER BY station_id"""
Q = stalls.Q


def send(records: list[tuple[int, str, str]]) -> None:
    """Each record with its partition and the producer's create time set by this script."""
    producer = kafkabox.producer()
    errors: list[str] = []
    for partition, station, clock in records:
        at = stalls.stamp(clock)
        value = {"station_id": station, "action": "lock", "event_at": at.isoformat()}
        producer.produce(
            stalls.TOPIC,
            key=station,
            value=json.dumps(value),
            partition=partition,
            timestamp=int(at.timestamp() * 1000),
            on_delivery=lambda error, _: errors.append(error.name()) if error else None,
        )
    if producer.flush(30) or errors:
        raise RuntimeError(f"produce failed: {errors}")


def oldest_unread(partition: int, offset: int) -> tuple[datetime, str]:
    """Read one record at the committed offset with another group ID; nothing is committed."""
    reader = Consumer(
        {"bootstrap.servers": BOOTSTRAP, "group.id": "monitor", "enable.auto.commit": False}
    )
    try:
        reader.assign([TopicPartition(stalls.TOPIC, partition, offset)])
        message = reader.poll(30)
        if message is None or message.error() or message.offset() != offset:
            raise RuntimeError(f"cannot read partition {partition} at offset {offset}")
        kind, millis = message.timestamp()
        name = "CreateTime" if kind == TIMESTAMP_CREATE_TIME else "LogAppendTime"
        return datetime.fromtimestamp(millis / 1000, stalls.stamp("00:00:00").tzinfo), name
    finally:
        reader.close()


def group(*extra: str) -> str:
    return tool(
        "kafka-consumer-groups.sh",
        *("--bootstrap-server", INSIDE, "--describe", "--group", stalls.GROUP, *extra),
    )


def check(conn: pg.Conn, clock: str, stations_sql: str) -> dict[str, Any]:
    """What the monitor sees at one stated time."""
    now = stalls.stamp(clock)
    text, state_text = group(), group("--state")
    line = next(x for x in state_text.splitlines() if x.startswith(stalls.GROUP))
    state, members = line.split()[-2:]
    partitions: list[dict[str, Any]] = []
    for row in describe(stalls.GROUP):
        unread = (
            oldest_unread(row["partition"], row["committed"])
            if row["committed"] < row["log_end"]
            else None
        )
        age = int((now - unread[0]).total_seconds()) if unread else None
        partitions.append(
            {k: row[k] for k in ("partition", "committed", "log_end", "lag")}
            | {
                "oldest_unread_at": unread[0].isoformat() if unread else None,
                "oldest_unread_type": unread[1] if unread else None,
                "oldest_unread_age_s": age,
                "behind": stalls.behind(age),
            }
        )
    count, newest, table_age = pg.query(conn, Q["table_freshness"], {"now": now})[0]
    return {
        "at": now.isoformat(),
        "describe": text,
        "describe_state": state_text,
        "group_state": state,
        "members": int(members),
        "partitions": partitions,
        "rows": count,
        "newest_event_at": newest,
        "table_age_s": table_age,
        "stations": [
            {"station_id": s, "newest_event_at": at, "age_s": age, "silent": stalls.silent(age)}
            for s, at, age in pg.query(conn, stations_sql, {"now": now})
        ],
    }


def story(conn: pg.Conn, stations_sql: str) -> dict[str, Any]:
    """The capture plan's checks A to F, in order, against one topic and one group."""
    checks: dict[str, Any] = {}
    look = partial(check, conn, stations_sql=stations_sql)
    loaders: list[stalls.Loader] = []

    def start(pause: tuple[int, ...] = ()) -> stalls.Loader:
        loaders.append(stalls.Loader(conn, pause))
        return loaders[-1]

    try:
        send(stalls.SENDS["A"])
        running = start()
        running.run()
        checks["A"] = look("08:00:00")
        running.close()
        send(stalls.SENDS["B"])
        checks["B"] = look("08:10:00")
        stopping = start(pause=(1,))
        stopping.run(commit_offsets=False)  # rows reach the table; the offsets are not committed
        stopping.close()
        checks["C"] = look("08:11:00")
        running = start()
        running.run()
        checks["C_restart"] = look("08:11:00")
        send(stalls.SENDS["D"])
        running.run()
        checks["D"] = look("08:22:00")
        running.run()  # the source has stopped: nothing to read
        checks["E"] = look("08:40:00")
        running.close()
        send(stalls.SENDS["F"])
        checks["F"] = look("09:12:00")
    finally:
        for loader in loaders:
            loader.close()
    return checks


def deadline(conn: pg.Conn) -> dict[str, Any]:
    rows = conn.execute(Q["deadline_from_expected_days"]).fetchall()  # type: ignore[arg-type]
    return {
        "from_expected_days": [
            {
                "day": str(day),
                "due_at": due.isoformat(),
                "published_at": published.isoformat() if published else None,
                "checked_at": checked.isoformat(),
                "state": stalls.deadline_state(due, published, checked),
            }
            for day, due, published, checked in rows
        ],
        "from_publications": [r[0] for r in pg.query(conn, Q["deadline_from_publications"])],
    }


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    conn.execute("SET timezone = 'UTC'")
    pg.script(conn, stalls.SQL / "001_schema.sql")
    kafkabox.new_topic(stalls.TOPIC, 2, TOPIC_CONFIG)
    checks = story(conn, FROM_EVENTS if mutate else Q["station_freshness"])
    log = kafkabox.read(stalls.TOPIC, 2)
    return {
        "clock": "simulated: event times and each check's time are set by the script",
        "kafka": kafkabox.versions(),
        "producer_config": kafkabox.PRODUCER,
        "topic_config": TOPIC_CONFIG,
        "stations": list(stalls.STATIONS),
        "limits_s": {"behind": stalls.BEHIND_S, "silent": stalls.SILENT_S},
        "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(stalls.SQL.glob("*.sql"))},
        "records": [[p, o, value["station_id"], value["event_at"]] for p, o, _, value in log],
        "checks": checks,
        "table": pg.query(conn, Q["table"]),
        "deadline": deadline(conn),
        "estimate": stalls.estimate(),
    }


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch7" / "mutant-p30.json" if mutate else OUT
    with kafkabox.broker():
        return pg.server(partial(capture, mutate=mutate), out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
