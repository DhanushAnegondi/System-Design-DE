"""P02 replication with transformation, PostgreSQL 16. Expected values typed by hand."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import masking

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p02" / "captured" / "capture.json"
RIDERS = ["u01", "u02", "u03", "u04", "u05", "u06"]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def by_key(table: dict[str, Any]) -> dict[str, dict[str, Any]]:
    assert table["rows"]
    return {row[0]: dict(zip(table["columns"], row, strict=True)) for row in table["rows"]}


def test_as_is_and_masked_copy(cap: Any) -> None:
    asis, masked = by_key(cap["s1"]["asis"]), by_key(cap["s1"]["masked"]["riders"])
    assert list(asis) == list(masked) == RIDERS
    assert (asis["u01"]["email"], asis["u01"]["phone"]) == ("asha@example.com", "555-0101")
    assert cap["s1"]["masked"]["riders"]["columns"] == [
        "rider_id",
        "email_token",
        "phone_last2",
        "birth_year",
        "home_zone",
    ]
    assert (masked["u01"]["phone_last2"], masked["u01"]["birth_year"]) == ("01", 1990)
    assert masked["u03"]["phone_last2"] is None
    for rider in RIDERS:
        assert len(masked[rider]["email_token"]) == 64
        for secret in ("full_name", "email", "phone", "birth_date"):
            assert str(asis[rider][secret] or "absent") not in map(str, masked[rider].values())


def test_tokens_join(cap: Any) -> None:
    assert cap["s2"]["matches"] == [["t1", "u02"], ["t2", "u01"], ["t3", "u01"]]
    assert cap["s2"]["without_lower_trim"] == [["t2", "u01"], ["t3", "u01"]]


def test_guessing_phones(cap: Any) -> None:
    assert cap["s3"] == {
        "candidates": 100,
        "stored_phones": 5,
        "found_unkeyed": 5,
        "found_in_keyed": 0,
    }


def test_new_key(cap: Any) -> None:
    assert cap["s4"]["riders_new_key"] == []
    assert [t for t, _ in cap["s4"]["tickets_too"]] == ["t1", "t2", "t3"]


def test_one_snapshot(cap: Any) -> None:
    assert cap["s5"] == {
        "added": "t5",
        "this_run": ["t1", "t2", "t3", "t4"],
        "next_run": ["t1", "t2", "t3", "t4", "t5"],
    }


def test_crash_before_commit(cap: Any) -> None:
    s = cap["s6"]
    zones = [s[k]["u01"] for k in ("before", "inside", "after_crash", "rerun")]
    assert zones == ["north", "south", "north", "south"]


def test_added_column(cap: Any) -> None:
    s = cap["s7"]
    assert s["asis"]["sqlstate"] == "42601"  # INSERT has more expressions than target columns
    assert s["masked_columns"] == cap["s1"]["masked"]["riders"]["columns"]
    assert len(s["masked_rows"]) == 6


def test_mask_at_read(cap: Any) -> None:
    s = cap["s8"]
    view = by_key(s["view"])
    assert list(view) == RIDERS
    assert view["u01"] == {
        "rider_id": "u01",
        "email_domain": "example.com",
        "phone_last2": "01",
        "birth_year": 1990,
        "home_zone": view["u01"]["home_zone"],
    }
    assert s["table"]["sqlstate"] == "42501"  # insufficient_privilege
    assert "rows" not in s["table"]


def test_estimate() -> None:
    assert masking.estimate() == {"read_bytes": 200_000_000, "token_bytes": 64_000_000}
