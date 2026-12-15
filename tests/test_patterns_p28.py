"""P28 constraints at write: PostgreSQL 16, delta-rs, PyIceberg. Expected values typed by hand from
the ten-row batch b1 of content/claims/p28.md; a load returns [inserted, repeats, rejected]."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import pgcapture as pg

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p28" / "captured" / "capture.json"
CARDS = ROOT / "sql" / "patterns" / "p28" / "cards.sql"
SEED = [["x001", "12.00"]]
LANDED = [["x001", "12.00"], ["x100", "8.50"], ["x107", "4.00"]]
REJECTS = [
    [2, "23514"],
    [3, "23503"],
    [4, "23502"],
    [5, "22008"],
    [6, "22P02"],
    [7, "23514"],
    [9, "conflict"],
]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_one_bad_row_refuses_the_statement(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    s = cap["plain_insert"]
    assert (s["two_rows"], s["after_two_rows"]) == ("23514", SEED)
    assert s["whole_batch"] is not None and s["whole_batch"][:2] in ("22", "23")
    assert s["after_whole_batch"] == SEED


def test_first_load_replay_and_fixed_rider(cap: Any) -> None:
    s = cap["load"]
    assert s["reader_while_open"] == SEED
    assert s["first"] == {"counts": [2, 1, 7], "rides": LANDED, "rejects": REJECTS}
    assert s["replay"] == {"counts": [0, 3, 7], "rides": LANDED, "rejects": REJECTS}
    assert s["rider_added"]["counts"] == [1, 3, 6]
    assert s["rider_added"]["rides"] == [*LANDED[:2], ["x102", "7.00"], LANDED[2]]
    assert s["rider_added"]["rejects"] == [r for r in REJECTS if r[0] != 3]
    assert s["printed_rejects"] == [2, 4, 5, 6, 7, 9]


def test_changed_reason_replaces_the_old_one(cap: Any) -> None:
    s = cap["reason_changes"]
    assert (s["before"], s["after"]) == ("23503", "conflict")
    assert s["reject_rows"] == 7


def test_abort_then_rerun(cap: Any) -> None:
    s = cap["abort"]
    assert (s["rides"], s["rejects"], s["rerun"]) == (SEED, [], [2, 1, 7])


def test_same_batch_from_two_sessions(cap: Any) -> None:
    s = cap["two_loaders"]
    assert s["waiting"] == "transactionid"
    assert s["second"] == [0, 3, 7]
    assert (s["rides"], s["reject_rows"]) == (LANDED, 7)


def test_opposite_order_batches_do_not_deadlock(cap: Any) -> None:
    s = cap["opposite_order"]
    assert s["a"] == [2, 0, 0]
    assert s["b"] == [0, 2, 0]


def test_rows_sharing_an_id_in_one_batch(cap: Any) -> None:
    s = cap["same_id"]
    assert s["both_valid"] == {"counts": [1, 0, 1], "fare": "5.00", "rejects": [[2, "conflict"]]}
    assert s["first_invalid"] == {"counts": [1, 0, 1], "fare": "6.00", "rejects": [[1, "23514"]]}


def test_older_version_is_held(cap: Any) -> None:
    s = cap["older_version"]
    assert (s["counts"], s["fare"], s["rejects"]) == ([0, 0, 1], "13.00", [[1, "conflict"]])


def test_other_errors_end_the_batch(cap: Any) -> None:
    s = cap["injected_error"]
    assert (s["sqlstate"], s["rides"], s["rejects"]) == ("53100", SEED, [])
    t = cap["swallowed_insert"]
    assert (t["sqlstate"], t["rides"], t["rejects"]) == ("P0002", SEED, [])


def test_threshold_and_empty_batch(cap: Any) -> None:
    s = cap["threshold"]
    assert s["sqlstate"] == "P0001"
    assert s["message"] == "batch b1: 7 of 10 rows rejected"
    assert (s["rides"], s["rejects"]) == (SEED, [])
    assert cap["empty_batch"] == [0, 0, 0]


def test_deferred_key_fails_at_commit(cap: Any) -> None:
    s = cap["deferred_fk"]
    assert s["counts"] == [3, 1, 6]
    assert (s["commit_sqlstate"], s["rides"], s["rejects"]) == ("23503", SEED, [])


def test_check_cannot_see_other_rows(cap: Any) -> None:
    s = cap["cross_row_check"]
    assert s["single_session"] == "23514"
    assert (s["two_sessions"], s["total"]) == ([None, None], "120.00")


def test_what_passes(cap: Any) -> None:
    s = cap["passes"]
    assert s["null_under_check"] is None
    assert s["null_with_not_null"] == "23502"
    assert s["two_null_unique"] is None
    assert s["nulls_not_distinct"] == "23505"
    assert s["null_foreign_key"] is None
    assert s["nan_one_sided"] is None
    assert s["nan_two_sided"] == "23514"
    assert s["stored_3_999"] == "4.00"


def test_check_then_insert_race(cap: Any) -> None:
    s = cap["race"]
    assert s["no_key_rows"] == 2
    assert (s["with_key_waiting"], s["with_key_second"], s["with_key_rows"]) == (
        "transactionid",
        "23505",
        1,
    )


def test_adding_a_rule_later(cap: Any) -> None:
    s = cap["rollout"]
    assert s["plain_add"] == "23514"
    assert s["new_bad_insert"] == "23514"
    assert s["unrelated_update_of_old_row"] == "23514"
    assert s["validate_before_fix"] == "23514"
    assert s["validate_after_fix"] is None
    assert s["unique_not_valid"] == "0A000"
    assert s["locks"] == {
        "plain_add_check": "AccessExclusiveLock",
        "not_valid_check": "AccessExclusiveLock",
        "validate": "ShareUpdateExclusiveLock",
        "add_foreign_key": "ShareRowExclusiveLock",
        "set_not_null": "AccessExclusiveLock",
    }
    assert s["not_null_column"] == "NO"
    assert s["set_not_null_skipped_scan"] is True


def test_lock_queue_and_lock_timeout(cap: Any) -> None:
    # an open reader holds the table: the add waits, a later reader queues behind it, and the
    # card's lock_timeout gives up (55P03), which lets the later reader through
    assert cap["lock_queue"] == {
        "add_waits_for": "relation",
        "later_reader_waits_for": "relation",
        "add": "55P03",
        "later_reader": 1,
        "holder_still_open": "idle in transaction",
    }


def test_practice_answers(cap: Any) -> None:
    s = cap["practice"]
    assert s["alone"] == [None] * 5
    assert s["stored"] == [["a", None], ["b", "NaN"], ["c", "2.00"], ["d", "1.00"], ["e", "1.00"]]
    assert s["bulk"] == ["23514", "23514", 0]
    assert s["upsert_older_fare"] == "10.00"
    assert s["not_valid"] == ["23514", "23514", "23514"]


def test_delta_and_iceberg(cap: Any) -> None:
    d = cap["delta"]
    assert d["engine"] == "1.7.0"
    assert d["add_over_bad_row"] is not None
    assert d["add_on_clean_rows"] is None
    assert d["mixed_batch"] == {"error": True, "version_moved": 0, "rows": 2}
    assert d["null_fare"] == {"error": True, "version_moved": 0, "rows": 2}
    assert d["clean_batch"] == {"error": False, "version_moved": 1, "rows": 4}
    assert d["duplicate_id"] == {"error": False, "version_moved": 1, "rows": 5}
    i = cap["iceberg"]
    assert i["engine"] == "0.12.0"
    assert i["same_id_twice"] == 2
    assert i["nullable_into_required"] == {"refused": True, "rows": 2}


def test_cards_ran_exactly_as_the_file_holds_them(cap: Any) -> None:
    cards = pg.steps(CARDS)
    assert set(cap["ran"]) == set(cards)
    for name, out in cap["ran"].items():
        assert out["sql"] == cards[name], name
        # the limited call is the one card meant to be refused
        assert out.get("sqlstate") == ("P0001" if name == "call_load_limit" else None), (name, out)
