"""scripts/bucket_orders.py: the committed orders placed by Iceberg's bucket[N] transform.

Oracles that do not come from the script: the spec's published test value for the string
"iceberg" (appendix B, 32-bit hash 1210000089) and counts taken from the CSV here.
"""

# scripts/ is put on sys.path at run time, which pyright does not follow.
# pyright: reportMissingImports=false, reportUnknownMemberType=false, reportUnknownVariableType=false

import csv
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import bucket_orders  # noqa: E402

from sdde.data import estimate  # noqa: E402

OUT = ROOT / "data" / "iceberg-partition-evolution" / "derived" / "buckets.json"
with (ROOT / "data" / "orders" / "generated" / "orders.csv").open(encoding="utf-8") as handle:
    ORDERS = list(csv.DictReader(handle))
VIEWS: dict[str, Any] = {v["id"]: v for v in bucket_orders.build()["views"]}


def placed(view: str) -> dict[str, int]:
    return {k["key"]: p["partition"] for p in VIEWS[view]["partitions"] for k in p["keys"]}


def test_the_hash_is_the_one_the_spec_publishes() -> None:
    for n in (4, 8, 1000):
        assert bucket_orders.bucket(n, "iceberg") == 1210000089 % n


def test_every_order_lands_once_and_all_rows_of_a_key_stay_together() -> None:
    assert list(VIEWS) == ["customer-4", "customer-8", "status-4", "status-8"]
    for view in VIEWS.values():
        column, n = view["column"], view["buckets"]
        assert [p["partition"] for p in view["partitions"]] == list(range(n))
        keys = [k for p in view["partitions"] for k in p["keys"]]
        assert Counter({k["key"]: k["rows"] for k in keys}) == Counter(r[column] for r in ORDERS)
        assert len(keys) == len({k["key"] for k in keys})  # no key in two partitions
        assert all(p["rows"] == sum(k["rows"] for k in p["keys"]) for p in view["partitions"])
        assert sum(p["rows"] for p in view["partitions"]) == len(ORDERS) == 300


def test_each_order_is_listed_with_its_two_keys_in_file_order() -> None:
    assert bucket_orders.build()["orders"] == [[r["customer_id"], r["status"]] for r in ORDERS]


def test_doubling_the_buckets_splits_a_partition_and_cannot_split_a_key() -> None:
    for column in ("customer", "status"):
        four, eight = placed(f"{column}-4"), placed(f"{column}-8")
        assert {key: p % 4 for key, p in eight.items()} == four


def test_the_status_key_is_hot() -> None:
    shipped = sum(r["status"] == "shipped" for r in ORDERS)
    assert shipped > len(ORDERS) * 0.8
    for view in ("status-4", "status-8"):
        assert max(p["rows"] for p in VIEWS[view]["partitions"]) >= shipped
    # 4 distinct statuses cannot fill 8 buckets.
    assert sum(p["rows"] == 0 for p in VIEWS["status-8"]["partitions"]) >= 4


def test_the_committed_file_is_a_fresh_run() -> None:
    assert OUT.read_bytes() == bucket_orders.render()
    assert json.loads(OUT.read_text("utf-8"))["engine"].startswith("PyIceberg ")


def test_the_sizing_decisions_hold_for_the_stated_inputs() -> None:
    """The words after each sizing result (assumptions.yaml) say which side of a limit it is on."""
    source = ROOT / "data" / "iceberg-partition-evolution" / "assumptions.yaml"
    model = estimate.load(source)
    got = {str(r["id"]): float(str(r["value"])) for r in estimate.estimate(model)}
    assert got["kafka_partitions"] == 13  # ceil(50000 / 4000) = ceil(12.5)
    assert got["hot_partition_rate"] == 10000 > model.inputs["consumer_events_per_second"]
    assert got["day_partition"] < 1_000_000_000 <= got["month_partition"]
    assert got["max_partitions"] == 100
