"""P11 versioned view swap, PostgreSQL 16. Expected values typed by hand."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import viewswap

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p11" / "captured" / "capture.json"
V1 = [["east", 18], ["north", 20], ["south", 15]]
V2 = [["east", 18], ["north", 25], ["south", 15]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def release(live: int, highest: int) -> dict[str, int]:
    return {"live_version": live, "highest_version": highest}


def test_build_beside_then_publish(cap: Any) -> None:
    assert cap["s1"] == {"view": V1, "rates_v2": V2}
    s = cap["s2"]
    assert s["rows_changed"] == 1
    assert (s["view"], s["release"]) == (V2, release(2, 2))
    assert s["rates_v1_before"] == s["rates_v1_after"] == V1


def test_rollback_before_commit(cap: Any) -> None:
    assert cap["s3"] == {"inside": V1, "view": V2, "release": release(2, 2)}


def test_failed_check_is_not_published(cap: Any) -> None:
    assert cap["s4"] == {
        "problems": {"missing_zones": ["east"], "bad_prices": ["south"]},
        "rows_changed": 0,
        "view": V2,
        "release": release(2, 2),
        "second_north": "23505",  # unique_violation: one price a zone
    }


def test_late_publish_after_roll_back(cap: Any) -> None:
    s = cap["s5"]
    assert s["roll_back"] == {"rows_changed": 1, "view": V1, "release": release(1, 2)}
    assert s["retry"] == {"rows_changed": 0, "view": V1, "release": release(1, 2)}


def test_two_publishers(cap: Any) -> None:
    assert cap["s6"] == {
        "waiting": ["Lock", "transactionid"],
        "first_rows_changed": 1,
        "second_rows_changed": 0,
        "release": release(4, 4),
    }


def test_write_after_build_is_missing(cap: Any) -> None:
    s = cap["s7"]
    assert ["west", 22] in s["view_before"]
    assert s["view_after"] and ["west", 22] not in s["view_after"]
    assert s["release"] == release(5, 5)


def test_open_reader_blocks_the_swap(cap: Any) -> None:
    s = cap["s8"]
    # 55P03 is lock_not_available
    assert s["with_timeout"] == {"sqlstate": "55P03", "release": release(5, 5)}
    assert s["waiting_lock"] == ["AccessExclusiveLock", False]
    assert s["new_reader"] == {"sqlstate": "55P03"}
    assert s["after_reader_commits"] == release(6, 6)


def test_view_columns(cap: Any) -> None:
    s = cap["s9"]
    assert s["renamed"]["sqlstate"] == "42P16"  # invalid_table_definition
    assert s["appended"] == ["zone", "cents_per_minute", "note"]


def test_reader_role(cap: Any) -> None:
    for moment, live in (("before", 6), ("after", 7)):
        s = cap["s10"][moment]
        assert s["live_version"] == live
        assert len(s["view"]) == 3
        assert s["live_table"] == s["rates_v1"] == "42501"  # insufficient_privilege


def test_drop(cap: Any) -> None:
    assert cap["s11"] == {
        "live": "2BP01",  # dependent_objects_still_exist
        "old": None,
        "roll_back_to_dropped": "42P01",  # undefined_table
        "release": release(7, 7),
    }


def test_estimate() -> None:
    assert viewswap.estimate() == {"version_bytes": 1_000_000_000, "kept_bytes": 3_000_000_000}
