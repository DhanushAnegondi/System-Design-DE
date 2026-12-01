"""Shared by the P05 and P16 captures: topics on the Kafka service of docker-compose.yml."""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
import subprocess
import time
from collections.abc import Generator, Sequence
from contextlib import contextmanager
from importlib.metadata import version
from typing import Any

from confluent_kafka import Consumer, KafkaException, Producer, TopicPartition, libversion
from confluent_kafka.admin import AdminClient
from confluent_kafka.cimpl import NewTopic

from sdde.capture.kafka import BOOTSTRAP, COMPOSE, IMAGE, tool

# Written into each capture. murmur2_random places keys as the Java producer does.
PRODUCER = {"enable.idempotence": True, "partitioner": "murmur2_random"}


@contextmanager
def broker() -> Generator[None]:
    try:
        subprocess.run([*COMPOSE, "up", "--detach", "--wait", "kafka"], check=True)
        yield
    finally:
        subprocess.run([*COMPOSE, "down", "--volumes"], check=False)


def versions() -> dict[str, str]:
    return {
        "image": IMAGE,
        "broker": tool("kafka-topics.sh", "--version").split()[0],
        "confluent_kafka": version("confluent-kafka"),
        "librdkafka": libversion()[0],
    }


def new_topic(
    name: str,
    partitions: int,
    config: dict[str, str] | None = None,
    wait: bool = True,
) -> None:
    """Create an empty topic and, unless `wait` is off, wait until every partition is led."""
    admin = AdminClient({"bootstrap.servers": BOOTSTRAP})
    if name in admin.list_topics(timeout=30).topics:
        raise RuntimeError(f"topic {name} already exists: the broker is not fresh")
    topic = NewTopic(name, partitions, 1, config=config or {})
    admin.create_topics([topic])[name].result(timeout=30)
    if wait:
        wait_until_led(name, partitions)


def wait_until_led(name: str, partitions: int) -> None:
    """Each leader answers an offset request. Sooner sends lost records (capture_p16 new_topic)."""
    c = consumer(f"ready-{name}")
    deadline = time.monotonic() + 60
    try:
        for number in range(partitions):
            while True:
                try:
                    if c.get_watermark_offsets(TopicPartition(name, number), timeout=5):
                        break
                except KafkaException:
                    pass
                if time.monotonic() > deadline:
                    raise RuntimeError(f"{name}-{number} never got a leader")
                time.sleep(0.2)
    finally:
        c.close()


def producer(**settings: Any) -> Producer:
    return Producer({"bootstrap.servers": BOOTSTRAP, **PRODUCER, **settings})


def send(topic: str, messages: Sequence[tuple[Any, ...]], **settings: Any) -> None:
    """Produce all, then flush once. An error or a report without an offset stops the capture.

    A message is (key, value) or (key, value, headers).
    """
    p = producer(**settings)
    errors: list[str] = []

    def done(error: Any, sent: Any) -> None:
        if error is not None:
            errors.append(error.name())
        elif sent.offset() is None:
            errors.append("delivered without an offset")

    for key, value, *headers in messages:
        p.produce(
            topic,
            key=key,
            value=json.dumps(value),
            headers=headers[0] if headers else None,
            on_delivery=done,
        )
    if p.flush(30) or errors:
        raise RuntimeError(f"produce to {topic} failed: {errors}")


def consumer(group: str) -> Consumer:
    return Consumer(
        {"bootstrap.servers": BOOTSTRAP, "group.id": group, "enable.auto.commit": False}
    )


def read(topic: str, partitions: int = 1) -> list[tuple[int, int, str, Any]]:
    """The whole log as (partition, offset, key, value), in partition and offset order."""
    out: list[tuple[int, int, str, Any]] = []
    for message in records(topic, partitions):
        key, value = message.key(), message.value()
        assert key is not None and value is not None
        out.append((message.partition(), message.offset(), key.decode(), json.loads(value)))
    return out


def records(topic: str, partitions: int = 1) -> list[Any]:
    """The whole log as the client's own messages: raw bytes and headers."""
    c = consumer(f"read-{topic}")
    out: list[Any] = []
    try:
        for number in range(partitions):
            low, high = c.get_watermark_offsets(TopicPartition(topic, number), timeout=30)
            c.assign([TopicPartition(topic, number, low)])
            offset = low
            while offset < high:
                message = c.poll(30)
                if message is None or message.error():
                    raise RuntimeError(f"cannot read {topic}-{number} at offset {offset}")
                out.append(message)
                offset += 1
    finally:
        c.close()
    return out
