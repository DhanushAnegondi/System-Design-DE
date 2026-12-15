"""Build the records the errors-and-replay drawing shows: four orders and one planted defect.

A later capture can write the same file shape in place of this one.
"""

import csv
import json
from pathlib import Path
from typing import Any

from sdde.data import orders

ROOT = Path(__file__).resolve().parents[1]
SLUG = "errors-and-replay"
IDS = ("ord_4821", "ord_4822", "ord_4823", "ord_4824")
PLANTED = {"order_id": "ord_4822", "field": "amount", "value": "abc"}


def build() -> dict[str, Any]:
    files = orders.build(orders.load_seed(ROOT / "data/orders/assumptions.yaml"))
    rows = {
        r["order_id"]: r for r in csv.DictReader(files["orders.csv"].decode("utf-8").splitlines())
    }
    fields = ("order_id", "customer_id", "amount", "status")
    return {
        "source": "data/orders/generated/orders.csv",
        "script": "scripts/generate_errors_example.py",
        # Offsets are the order they are drawn in one partition, not from a broker.
        "orders": [{"offset": i, **{f: rows[key][f] for f in fields}} for i, key in enumerate(IDS)],
        "planted": PLANTED,
    }


if __name__ == "__main__":
    text = json.dumps(build(), indent=2) + "\n"
    for path in (
        ROOT / f"data/{SLUG}/records.json",
        ROOT / f"site/src/components/stages/{SLUG}/records.json",
    ):
        path.write_text(text, encoding="utf-8", newline="\n")
