"""P22 anonymize or pseudonymize, PostgreSQL 16. Expected values typed by hand.

Tokens are recomputed here with Python's own hmac from the demo keys, not read back from the server.
"""

import hashlib
import hmac
import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p22" / "captured" / "capture.json"
EMAILS = ["asha@example.com"] + [f"rider{n:02d}@example.com" for n in range(2, 24)]
GONE = {"asha_rows": 0}


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def mac(key: bytes, data: bytes) -> bytes:
    return hmac.new(key, data, hashlib.sha256).digest()


def test_engine(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["isolation"] == "read committed"


def test_one_rider_row_and_its_two_hashes(cap: Any) -> None:
    assert cap["asha"] == {
        "email": "asha@example.com",
        "zone": "z1",
        "birth_year": 2000,
        "plain_sha256": hashlib.sha256(b"asha@example.com").hexdigest(),
        "token": mac(b"k1", b"asha@example.com").hex(),
    }


def test_plain_hash_is_matched_and_keyed_hash_needs_the_key(cap: Any) -> None:
    assert cap["hashes"] == {
        "riders": 23,
        "candidates": 1000,
        "plain_matches": 23,
        "keyed_against_plain": 0,
        "keyed_with_key": 23,
    }


def test_normalize_before_hashing(cap: Any) -> None:
    assert cap["normalize"] == {"raw_tokens": 2, "normalized_tokens": 1}


def test_two_loaders_one_mapping_row(cap: Any) -> None:
    assert cap["mapping"] == {
        "waiting": ["Lock", "transactionid"],
        "first_returned": 1,
        "second_returned": 0,  # DO NOTHING returns no row, hence the separate SELECT
        "mapping_rows": 1,
        "same_token": True,
        "uuid_version": "4",
    }


def test_small_cell_and_release(cap: Any) -> None:
    s = cap["release"]
    assert s["ten_year_cells"] == [["z1", "20-29", 12], ["z1", "30-39", 9], ["z1", "40-49", 2]]
    assert s["below_5"] == [["z1", "40-49", 2]]
    assert s["released"] == [["z1", "20-29", 12], ["z1", "30-49", 11]]
    assert s["released_total"] == 23


def test_suppressed_cell_is_recovered(cap: Any) -> None:
    assert cap["suppressed"] == {
        "published": [["z1", "20-29", 12], ["z1", "30-39", 9]],
        "printed_total": 23,
        "recovered": 2,
        "sum_of_published": 21,
    }


def test_two_riders_ten_trips_is_flagged(cap: Any) -> None:
    s = cap["many_trips"]
    assert (s["trips"], s["riders"]) == (10, 2)
    assert ["z2", "20-29", 2] in s["below_5"]


def test_check_counts_one_rider_twice_during_a_conversion(cap: Any) -> None:
    s = cap["mixed_versions"]
    assert (s["riders"], s["tokens"]) == (3, 6)
    assert [row for row in s["below_5"] if row[0] == "z3"] == []  # 3 riders pass the check
    assert [row for row in s["below_5_converted"] if row[0] == "z3"] == [["z3", "20-29", 3]]


def test_convert_to_key_2_is_idempotent(cap: Any) -> None:
    s = cap["convert"]
    assert (s["first_run"], s["second_run"], s["version_1_left"]) == (23, 0, 0)
    expected = [
        [f"t{n:02d}", mac(b"k2", mac(b"k1", email.encode())).hex(), 2]
        for n, email in enumerate(EMAILS, start=1)
    ]
    assert len(expected) == 23
    assert s["rows"] == expected


def test_late_version_1_row_is_converted_by_the_next_run(cap: Any) -> None:
    s = cap["convert"]
    assert (s["late_inserted"], s["after_late_run"], s["version_1_left_after"]) == (1, 1, 0)


def test_erased_then_converted_then_replayed(cap: Any) -> None:
    s = cap["erased_then_convert"]
    assert s["block_versions"] == [1, 2]
    assert s["converted"] == 22
    assert s["block_versions_after_prune"] == [2]
    assert s["after_replay"] == GONE


def test_late_version_1_loader_skips_the_erased_rider(cap: Any) -> None:
    assert cap["late_v1_loader"] == {"inserted": 1, **GONE}  # only the other rider's late trip


def test_version_2_loader_before_the_update_skips_the_erased_rider(cap: Any) -> None:
    assert cap["early_v2_loader"] == {"inserted": 1, **GONE}


def test_expansion_after_a_dual_form_erasure(cap: Any) -> None:
    s = cap["dual_erasure"]
    t1 = mac(b"k1", b"asha@example.com")
    assert s["block"] == [[t1.hex(), 1], [mac(b"k2", t1).hex(), 2]]
    assert s["expansion_added"] == 0
    assert s["after_both_loaders"] == GONE


def test_order_of_the_two_first_steps(cap: Any) -> None:
    s = cap["order"]
    assert s["erasure_switched_first"] == GONE
    assert s["expansion_first"] == {"asha_rows": 2}  # a one-form erasure after it, then version 2


def test_erase_then_replay(cap: Any) -> None:
    assert cap["erase_replay"] == {"riders": 22, "trips": 23, **GONE}


def test_loader_holds_the_lock_while_erasure_starts(cap: Any) -> None:
    assert cap["race"]["loader_first"] == {"erasure": ["Lock", "advisory"], **GONE}


def test_erasure_holds_the_lock_while_the_loader_starts(cap: Any) -> None:
    assert cap["race"]["erasure_first"] == {"loader": ["Lock", "advisory"], "inserted": 1, **GONE}


def test_shared_locks_do_not_block_each_other(cap: Any) -> None:
    assert cap["two_loaders"] == {"second_inserted": 2}  # both late rows
