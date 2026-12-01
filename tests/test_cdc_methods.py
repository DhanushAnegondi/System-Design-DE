"""CDC claim sheet, real PostgreSQL 19 capture: watermark extract and logical decoding.

Rows are [order_id, status, amount, source_version]. Reads the committed capture (SDDE_CAPTURE
points at a mutant copy). LSNs and transaction ids are not asserted.
"""

import json
import os
import re
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "cdc" / "methods" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_server_and_sql(cap: Any) -> None:
    assert cap["server_version"].startswith("19")
    files = {
        p.name: p.read_text(encoding="utf-8") for p in (ROOT / "sql/cdc/methods").glob("*.sql")
    }
    assert len(files) > 0 and cap["sql"] == files


def test_watermark_sees_last_values_and_no_delete(cap: Any) -> None:
    w = cap["watermark"]
    assert [r[0] for r in w["first_extract"]] == [4821, 4822, 4823]
    # paid (v2) and the delete happened between the reads.
    assert w["second_extract"] == [[4821, "refunded", 30, 3]]
    assert w["source"] == [[4821, "refunded", 30, 3], [4823, "new", 45, 1]]
    assert w["target"] == [
        [4821, "refunded", 30, 3],
        [4822, "new", 18, 1],
        [4823, "new", 45, 1],
    ]
    assert w["keys_only_in_target"] == [4822]


def test_watermark_misses_a_late_commit(cap: Any) -> None:
    late = cap["late_commit"]
    assert [r[0] for r in late["extract_while_open"]] == [4825]
    assert late["watermark"] == "2026-07-01 10:00:05"
    assert late["next_extract"] == []
    assert [r[0] for r in late["overlap_extract"]] == [4824, 4825]
    assert [r[0] for r in late["target_after_overlap"]] == [4821, 4822, 4823, 4824, 4825]


def keys(lines: list[str]) -> list[tuple[str, int]]:
    found = [re.match(r"table shop\.orders: (\w+): order_id\[integer\]:(\d+)", x) for x in lines]
    return [(m[1], int(m[2])) for m in found if m]


def test_logical_decoding_lines(cap: Any) -> None:
    log = cap["logical"]
    expected = [
        ("INSERT", 4821),
        ("INSERT", 4822),
        ("INSERT", 4823),
        ("UPDATE", 4821),
        ("UPDATE", 4821),
        ("DELETE", 4822),
    ]
    assert keys(log["peek_first"]) == expected
    assert log["peek_second"] == log["peek_first"] == log["get_first"]
    assert log["get_second"] == []
    assert log["slots_after_drop"] == 0
    paid, refunded = [x for x in log["peek_first"] if "UPDATE" in x]
    assert "'paid'" in paid and "'refunded'" in refunded
    # Default replica identity: a delete logs the key and not the row's other values.
    delete = next(x for x in log["peek_first"] if "DELETE" in x)
    assert "status" not in delete
