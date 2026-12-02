"""Place the committed generated orders with PyIceberg's bucket[N] transform (make buckets).

Iceberg's transform only: Kafka and Spark use their own hashing, so these placements say nothing
about them. Writes data/iceberg-partition-evolution/derived/buckets.json.
"""

# pyiceberg's transform returns an untyped callable.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false

import csv
import json
from collections import Counter
from importlib.metadata import version
from pathlib import Path
from typing import Any

from pyiceberg.transforms import BucketTransform
from pyiceberg.types import StringType

ROOT = Path(__file__).resolve().parents[1]
ORDERS = ROOT / "data" / "orders" / "generated" / "orders.csv"
OUT = ROOT / "data" / "iceberg-partition-evolution" / "derived" / "buckets.json"
# (view id, key column, N). status is the deliberately skewed key: four values, most rows "shipped".
VIEWS = [
    ("customer-4", "customer_id", 4),
    ("customer-8", "customer_id", 8),
    ("status-4", "status", 4),
    ("status-8", "status", 8),
]


def bucket(n: int, value: str) -> int:
    placed = BucketTransform(n).transform(StringType())(value)
    assert placed is not None  # only a null input gives null
    return int(placed)


def build() -> dict[str, Any]:
    with ORDERS.open(encoding="utf-8", newline="") as handle:
        orders = list(csv.DictReader(handle))
    views: list[dict[str, Any]] = []
    for view, column, n in VIEWS:
        partitions: list[dict[str, Any]] = [
            {"partition": i, "keys": [], "rows": 0} for i in range(n)
        ]
        for key, rows in sorted(Counter(order[column] for order in orders).items()):
            target = partitions[bucket(n, key)]
            target["keys"].append({"key": key, "rows": rows})
            target["rows"] += rows
        views.append({"id": view, "column": column, "buckets": n, "partitions": partitions})
    return {
        "engine": f"PyIceberg {version('pyiceberg')}",
        "script": "scripts/bucket_orders.py",
        "command": "make buckets",
        "input": ORDERS.relative_to(ROOT).as_posix(),
        "rows": len(orders),
        # [customer_id, status] of every order in file order: the page moves each one.
        "orders": [[order["customer_id"], order["status"]] for order in orders],
        "views": views,
    }


def render() -> bytes:
    return (json.dumps(build(), separators=(",", ":")) + "\n").encode()


if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(render())
    print(f"wrote {OUT}")
