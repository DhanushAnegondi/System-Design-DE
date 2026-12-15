"""The errors-and-replay drawing's records: four generated orders with one planted defect."""

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SLUG = "errors-and-replay"
COPIES = (
    ROOT / f"data/{SLUG}/records.json",
    ROOT / f"site/src/components/stages/{SLUG}/records.json",
)


def test_committed_records_are_the_script_output_and_match_the_orders() -> None:
    script = ROOT / "scripts/generate_errors_example.py"
    spec = importlib.util.spec_from_file_location("errors_example", script)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    built = (json.dumps(module.build(), indent=2) + "\n").encode("utf-8")
    assert [path.read_bytes() for path in COPIES] == [built, built]
    data = json.loads(built)
    # Read by hand from data/orders/generated/orders.csv.
    assert [
        (o["order_id"], o["customer_id"], o["amount"], o["status"]) for o in data["orders"]
    ] == [
        ("ord_4821", "cus_021", "237.51", "refunded"),
        ("ord_4822", "cus_035", "55.27", "shipped"),
        ("ord_4823", "cus_019", "45.01", "shipped"),
        ("ord_4824", "cus_032", "45.88", "shipped"),
    ]
    assert [o["offset"] for o in data["orders"]] == [0, 1, 2, 3]
    assert data["planted"] == {"order_id": "ord_4822", "field": "amount", "value": "abc"}
