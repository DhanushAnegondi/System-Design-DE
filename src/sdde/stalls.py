"""P30: the consumer that loads dock events, and the checks that notice a stalled flow."""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
import time
from datetime import datetime
from typing import Any

from confluent_kafka import Consumer, TopicPartition

from sdde import pgcapture as pg
from sdde.capture.kafka import BOOTSTRAP

SQL = pg.ROOT / "sql" / "patterns" / "p30"
Q = pg.steps(SQL / "steps.sql")
TOPIC = "dock-events"
GROUP = "station-status"
STATIONS = ("S1", "S2", "S3", "S4")  # S4 never sends
BEHIND_S = 5 * 60  # oldest unread record
SILENT_S = 10 * 60  # newest event of a station
DAY = "2026-11-20"
# step: (partition, station, event time HH:MM:SS) of the records produced before that check.
SENDS: dict[str, list[tuple[int, str, str]]] = {
    "A": [(0, "S1", "07:58:00"), (0, "S2", "07:59:00"), (1, "S3", "07:59:00")],
    "B": [
        (0, "S1", "08:01:00"),
        (0, "S2", "08:02:00"),
        (0, "S1", "08:03:00"),
        (1, "S3", "08:02:00"),
    ],
    "D": [(0, "S1", "08:20:00"), (0, "S2", "08:21:00")],
    "F": [(1, "S3", "08:42:00")] + [(0, "S1", f"09:11:0{n}") for n in range(5)],
}


def stamp(clock: str) -> datetime:
    return datetime.fromisoformat(f"{DAY}T{clock}+00:00")


def behind(age_s: int | None) -> bool:
    """No unread record is never behind."""
    return age_s is not None and age_s > BEHIND_S


def silent(age_s: int | None) -> bool:
    """A station with no row at all is silent."""
    return age_s is None or age_s > SILENT_S


def deadline_state(due_at: datetime, published_at: datetime | None, checked_at: datetime) -> str:
    if published_at is not None:
        return "met" if published_at <= due_at else "missed: late"
    return "pending" if checked_at <= due_at else "missed: not there"


def seconds_to_clear(lag: int, produced: int, consumed: int) -> int | None:
    """None: the consumer is not faster than the producer, so the backlog never clears."""
    return None if consumed <= produced else lag // (consumed - produced)


def estimate() -> dict[str, int | None]:
    """Assumed: 200 records/s produced, 500 consumed, a 10-minute stop, a check each minute."""
    left = 200 * 600
    return {
        "records_left_after_stop": left,
        "seconds_to_clear": seconds_to_clear(left, 200, 500),
        "minutes_until_alarm": 5 + 1,
    }


class Loader:
    """A group member. Per batch: insert, commit the database, then commit the offset."""

    def __init__(self, conn: pg.Conn, pause: tuple[int, ...] = ()) -> None:
        self.conn = conn
        self.assigned: list[TopicPartition] = []
        self.pause = pause
        self.consumer = Consumer(
            {
                "bootstrap.servers": BOOTSTRAP,
                "group.id": GROUP,
                "client.id": "consumer-loader",
                "enable.auto.commit": False,
                "auto.offset.reset": "earliest",
            }
        )
        self.consumer.subscribe([TOPIC], on_assign=self._assigned)

    def _assigned(self, consumer: Any, partitions: list[TopicPartition]) -> None:
        consumer.assign(partitions)
        consumer.pause([p for p in partitions if p.partition in self.pause])
        self.assigned = partitions

    def run(self, commit_offsets: bool = True) -> int:
        """Read every unpaused partition to its end. Returns the records handled."""
        handled = 0
        deadline = time.monotonic() + 60
        while True:
            if time.monotonic() > deadline:
                raise RuntimeError("the consumer did not reach the end of the log")
            batch = self.consumer.consume(100, timeout=0.5)  # also serves the assignment
            if not batch:
                if self._caught_up():
                    return handled
                continue
            with self.conn.transaction():
                for message in batch:
                    if message.error():
                        raise RuntimeError(f"consume failed: {message.error()}")
                    value = message.value()
                    assert value is not None
                    place = {"topic": TOPIC, "partition": message.partition()}
                    pg.query(
                        self.conn,
                        Q["add_event"],
                        place | {"offset": message.offset()} | json.loads(value),
                    )
            if commit_offsets:
                self.consumer.commit(asynchronous=False)
            handled += len(batch)

    def _caught_up(self) -> bool:
        if not self.assigned:
            return False
        wanted = [p.partition for p in self.assigned if p.partition not in self.pause]
        for number in wanted:
            _, end = self.consumer.get_watermark_offsets(TopicPartition(TOPIC, number), timeout=30)
            at = self.consumer.position([TopicPartition(TOPIC, number)])[0].offset
            if at < 0:  # nothing fetched since the assignment
                at = self.consumer.committed([TopicPartition(TOPIC, number)], timeout=30)[0].offset
            if max(at, 0) < end:
                return False
        return True

    def close(self) -> None:
        self.consumer.close()  # leaves the group; auto commit is off, so nothing is committed
