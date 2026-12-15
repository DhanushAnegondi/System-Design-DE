"""H4 SQL execution and performance on PostgreSQL 16. Expected values derived by hand.

Fixture (sql/h4/setup.sql): ride n = 0..19999 has ride_id n+1, 1,000 rides a day for 20 days;
even n is hub station 1 (10,000 rides); odd n goes round stations 2..50, so station 7 has 204;
fare = 2.00 + ((n * 37) mod 1000) / 100, which sums to 6,995.00 per 1,000 rides. One more day
2026-03-21 adds 5,000 rides and payments. No timing is asserted.
"""

import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "h4" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def nodes(run: Any) -> Iterator[Any]:
    todo = [run["plan_json"]]
    while todo:
        node = todo.pop()
        todo += node.get("Plans", [])
        yield node


def scan(run: Any, table: str) -> Any:
    """The one node that reads `table`."""
    found = [n for n in nodes(run) if n.get("Relation Name") == table]
    assert len(found) == 1, (table, [n["Node Type"] for n in nodes(run)])
    return found[0]


def total(node: Any) -> int:
    return node["Actual Rows"] * node["Actual Loops"]


def test_fixture_and_no_timing(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["setup"] == {
        "stations": 50,
        "rides": 20000,
        "days": 20,
        "payments": 20000,
        "fares": "139900.00",
        "station_1": 10000,
        "station_7": 204,
        "city_c7": 1020,
    }
    text = json.dumps(cap)
    assert "Execution Time" not in text and "Planning Time" not in text
    assert "actual time" not in text


def test_k1_hub_and_rare_station(cap: Any) -> None:
    k1 = cap["k1"]
    assert k1["station_1"]["result"] == [[10000, "69900.00"]]
    assert k1["station_7"]["result"][0][0] == 204
    assert total(scan(k1["station_1"], "rides")) == 10000
    assert total(scan(k1["station_7"], "rides")) == 204
    mcv = dict(k1["most_common"])
    assert (mcv["1"], mcv["7"]) == (0.5, 0.0102)  # 10,000 and 204 of 20,000


def test_k2_loops_multiply(cap: Any) -> None:
    k2 = cap["k2"]
    shown = k2["forced"] or k2["default"]
    assert k2["default"]["row_count"] == shown["row_count"] == 204
    assert [r[0] for r in shown["first_rows"]] == [12, 110, 208, 306, 404]
    looped = [n for n in nodes(shown) if n["Actual Loops"] > 1]
    assert looped
    assert all(total(n) == 204 for n in looped if n.get("Relation Name") == "payments")
    assert any(n.get("Relation Name") == "payments" for n in looped)


def test_k3_stale_estimate(cap: Any) -> None:
    k3 = cap["k3"]
    assert k3["row_count"] == 5000
    assert k3["first_rows"][0][0] == 20001
    for table in ("rides", "payments"):
        node = scan(k3, table)
        if "ride_day" in json.dumps(node) or "pay_day" in json.dumps(node):
            assert node["Plan Rows"] < 5000, table
    assert scan(k3, "rides")["Plan Rows"] < 500


def test_k4_analyze_moves_the_estimate(cap: Any) -> None:
    k3, k4 = cap["k3"], cap["k4"]
    before = scan(k3, "rides")["Plan Rows"]
    after = scan(k4, "rides")["Plan Rows"]
    assert abs(after - 5000) < abs(before - 5000)
    assert abs(after - 5000) <= 100  # 25,000 rows are all in the sample
    joins = [n["Plan Rows"] for n in nodes(k4) if "Join" in n["Node Type"]]
    assert joins == [1000]  # 5,000 x 5,000 / 25,000: columns taken as independent, still low
    assert (k4["row_count"], k4["rows_sha256"]) == (5000, k3["rows_sha256"])


@pytest.mark.parametrize("query", ["sort", "join"])
def test_k5_spill(cap: Any, query: str) -> None:
    small, large = cap["k5"][query]["64kB"], cap["k5"][query]["64MB"]
    assert small["row_count"] == large["row_count"] == 25000
    assert small["rows_sha256"] == large["rows_sha256"]
    if query == "sort":
        assert [r[0] for r in small["first_rows"]] == [1, 1001, 2001, 3001, 4001]
        sorts = [
            [n["Sort Space Type"] for n in nodes(r) if n["Node Type"] == "Sort"]
            for r in (small, large)
        ]
        assert sorts == [["Disk"], ["Memory"]]
    else:
        batches = [
            [n["Hash Batches"] for n in nodes(r) if n["Node Type"] == "Hash"]
            for r in (small, large)
        ]
        assert batches[0] and batches[0][0] > 1
        assert batches[1] == [1]


def test_k6_dependent_columns(cap: Any) -> None:
    for case, actual in (("c7", 204), ("c1", 0)):
        for state in ("before", "after"):
            assert total(scan(cap["k6"][case][state], "rides")) == actual
    before = scan(cap["k6"]["c7"]["before"], "rides")["Plan Rows"]
    after = scan(cap["k6"]["c7"]["after"], "rides")["Plan Rows"]
    assert before < 50  # about 204 x 1,020 / 20,000 = 10
    assert abs(after - 204) < abs(before - 204)
    # incompatible constants: the dependency still assumes they fit
    assert scan(cap["k6"]["c1"]["after"], "rides")["Plan Rows"] > 0


def test_k7_generic_and_custom(cap: Any) -> None:
    k7 = cap["k7"]
    for mode in ("generic", "custom"):
        assert total(scan(k7[mode]["1"], "rides")) == 10000
        assert total(scan(k7[mode]["7"], "rides")) == 204
    kinds = [[n["Node Type"] for n in nodes(k7["generic"][s])] for s in ("1", "7")]
    assert kinds[0] == kinds[1]
    for station in ("1", "7"):
        assert "$1" in k7["generic"][station]["plan_text"]
        assert "$1" not in k7["custom"][station]["plan_text"]
        assert f"(station_id = {station})" in k7["custom"][station]["plan_text"]


def test_k8_rollback_and_without(cap: Any) -> None:
    k8 = cap["k8"]
    assert k8["rolled_back"] == {"before": "174875.00", "after": "174875.00"}
    assert k8["copy"] == {"before": "174875.00", "after": "199875.00"}  # plus 25,000 x 1.00
