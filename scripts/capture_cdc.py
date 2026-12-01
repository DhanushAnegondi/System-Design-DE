"""`make capture-cdc`: Postgres, Kafka and Debezium in Docker, one CDC run, then remove them."""

import argparse
import sys
from pathlib import Path

import psycopg
from confluent_kafka import KafkaException

from sdde.capture import cdc

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    default = ROOT / "data" / "cdc-wal-debezium" / "captured"
    parser.add_argument("--out", type=Path, default=default)
    args = parser.parse_args()
    try:
        # A slot or offset left by an earlier run would change the run, so start from nothing.
        cdc.compose("down", "--volumes")
        try:
            cdc.compose("up", "--detach", "--wait", "--wait-timeout", "240", *cdc.SERVICES)
            run = cdc.capture()
        finally:
            cdc.compose("down", "--volumes")
    except (cdc.CaptureError, KafkaException, psycopg.Error, OSError) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    cdc.write(run, args.out)
    print(f"capture-cdc: {len(run['steps'])} steps in {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
