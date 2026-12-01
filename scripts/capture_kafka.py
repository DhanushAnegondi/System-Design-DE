"""`make capture-kafka`: one Kafka node in Docker, the consumer-group runs, then remove the node."""

import argparse
import subprocess
import sys
from pathlib import Path

from confluent_kafka import KafkaException

from sdde.capture import kafka

ROOT = Path(__file__).resolve().parents[1]


def compose(*args: str) -> bool:
    try:
        return subprocess.run([*kafka.COMPOSE, *args]).returncode == 0
    except OSError as exc:
        print(f"error: cannot run docker: {exc}", file=sys.stderr)
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    default = ROOT / "data" / "kafka-partitions-offsets-groups" / "captured"
    parser.add_argument("--out", type=Path, default=default)
    args = parser.parse_args()
    # A topic or group left by an earlier run would change every offset, so start from nothing.
    if not compose("down", "--volumes"):
        return 1
    try:
        if not compose("up", "--detach", "--wait", "--wait-timeout", "180", "kafka"):
            print("error: docker compose could not start Kafka", file=sys.stderr)
            return 1
        run = kafka.capture()
    except (kafka.CaptureError, KafkaException, OSError) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if not compose("down", "--volumes"):
            print("warning: docker compose down failed", file=sys.stderr)
    kafka.write(run, args.out)
    print(f"capture-kafka: {len(run['orders'])} orders, {len(run['runs'])} runs in {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
