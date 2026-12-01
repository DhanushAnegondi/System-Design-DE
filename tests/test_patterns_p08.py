"""P08 capture. Rows are [store, product, quantity, version, deleted]; every expected value is
worked by hand from the claim sheet's practice and from the inputs named in each test."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p08" / "captured" / "capture.json"

BEFORE = [
    ["S1", "eggs", 30, 5, False],
    ["S1", "milk", 12, 3, False],
    ["S2", "bread", 4, 7, False],
    ["S2", "milk", 8, 2, False],
    ["S3", "milk", 5, 2, False],
]
AFTER_RUN_1 = [
    ["S1", "eggs", 30, 5, False],
    ["S1", "milk", 9, 4, False],
    ["S1", "yogurt", None, 2, True],
    ["S2", "bread", 4, 7, False],
    ["S2", "juice", 15, 1, False],
    ["S2", "milk", None, 3, True],
    ["S3", "milk", 5, 2, False],
]
AFTER_RUN_2 = [["S1", "milk", 11, 5, False] if r[:2] == ["S1", "milk"] else r for r in AFTER_RUN_1]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def numbered(*outcomes: str) -> list[list[Any]]:
    return [[n, o] for n, o in enumerate(outcomes, 1)]


def live(rows: list[Any]) -> tuple[int, int, int]:
    alive = [r for r in rows if not r[4]]
    return len(rows), len(alive), sum(r[2] for r in alive)


def test_practice_runs(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    p = cap["practice"]
    assert p["before"] == BEFORE
    assert p["run_1"]["outcomes"] == numbered(
        "applied", "duplicate", "stale", "conflict", "applied", "applied", "applied"
    )
    assert p["after_run_1"] == AFTER_RUN_1
    assert live(p["after_run_1"]) == (7, 5, 63)
    assert p["run_2"]["outcomes"] == numbered("stale", "applied")
    assert p["after_run_2"] == AFTER_RUN_2
    assert live(p["after_run_2"])[2] == 65


def test_practice_undo_and_reapply(cap: Any) -> None:
    p = cap["practice"]
    assert p["undo_1_while_2_applied"] == "refused"
    assert p["rows_after_refusal"] == AFTER_RUN_2
    assert (p["undo_2"], p["undo_1"], p["undo_1_again"]) == ("undone", "undone", "already_undone")
    assert p["restored"] == BEFORE
    assert p["reapplied"] == AFTER_RUN_2


def test_every_run_has_one_outcome_per_input_and_one_before_image_per_key(cap: Any) -> None:
    records = cap["practice"]["records"]
    # [run_no, inputs, outcomes, before-images, applied outcomes]
    assert records == [[1, 7, 7, 4, 4], [2, 2, 2, 1, 1]]


def test_resend_and_other_content(cap: Any) -> None:
    r = cap["resend"]
    assert r["status"] == "stored"
    assert r["outcomes"] == numbered("applied")
    assert r["other_content"] == "batch_rejected"
    assert r["unchanged"] is True and r["rows_checked"] > 0


def test_mixed_versions_and_ties(cap: Any) -> None:
    m = cap["dedupe"]["mixed"]
    # inputs: v4 qty 9, v5 qty 7, v5 qty 7 (identical tie), v4 qty 9 (identical, lower)
    assert m["outcomes"] == numbered(
        "superseded_in_batch", "applied", "duplicate_in_batch", "superseded_in_batch"
    )
    assert m["row"] == [["S1", "milk", 7, 5, False]]
    assert m["before_images"] == 1
    tie = cap["dedupe"]["lower_version_tie"]
    assert tie["status"] == "batch_rejected" and tie["outcomes"] == []
    assert tie["row"] == [["S1", "milk", 12, 3, False]]
    assert tie["runs"] == 0


def test_raw_merge_errors(cap: Any) -> None:
    assert cap["raw_merge"]["two_updates_one_row"]["sqlstate"] == "21000"
    assert cap["raw_merge"]["two_inserts_one_key"]["sqlstate"] == "23505"
    assert cap["raw_merge"]["rows_unchanged"] is True


def test_marked_delete_against_real_delete(cap: Any) -> None:
    d = cap["deletes"]
    assert d["marked"]["late_upsert"] == numbered("stale")
    assert d["marked"]["row"] == [["S2", "milk", None, 3, True]]
    assert d["resent_delete"] == numbered("duplicate")
    # with the row really removed, the older upsert finds no match and inserts it again
    assert d["removed"]["late_upsert"] == numbered("applied")
    assert d["removed"]["row"] == [["S2", "milk", 8, 2, False]]
    assert d["delete_unseen_key"] == [["S1", "yogurt", None, 2, True]]


def test_crash_and_lost_reply(cap: Any) -> None:
    c = cap["crash"]
    assert c["seen_after_crash"] == BEFORE
    assert c["runs_after_crash"] == 0
    assert c["rerun"] == "applied_run"
    assert c["rows_after_rerun"] == AFTER_RUN_1
    lost = cap["lost_reply"]
    assert lost["retry"] == "stored" and lost["runs"] == 1
    assert lost["rows"] == AFTER_RUN_1


def test_bad_unit_run_and_recovery(cap: Any) -> None:
    r = cap["recovery"]
    # 3 cases of milk and 2 cases written as bottles
    assert r["after_bad_run"] == [["S1", "milk", 3, 4, False], ["S3", "milk", 2, 3, False]]
    assert r["corrected_same_id"] == {
        "status": "stored",
        "outcomes": numbered("applied", "applied"),
    }
    assert r["corrected_new_id"]["outcomes"] == numbered("conflict", "conflict")
    assert r["rows_unchanged_by_corrected_code"] is True
    assert r["undo_bad_run_first"] == "refused"
    assert r["undo_order"] == [["good-2", "undone"], ["bad-1-new", "undone"], ["bad-1", "undone"]]
    assert r["restored"] == BEFORE
    assert [[b, o] for b, o in r["replayed"]] == [
        ["bad-1", numbered("applied", "applied")],
        ["bad-1-new", numbered("duplicate", "duplicate")],
        ["good-2", numbered("applied", "applied")],
    ]
    assert r["final"] == [
        ["S1", "eggs", 28, 6, False],
        ["S1", "milk", 5, 5, False],
        ["S2", "bread", 4, 7, False],
        ["S2", "milk", 8, 2, False],
        ["S3", "milk", 24, 3, False],
    ]
    assert r["run_log"] == [
        [1, "bad-1", "undone"],
        [2, "bad-1-new", "undone"],
        [3, "good-2", "undone"],
        [4, "bad-1", "applied"],
        [5, "bad-1-new", "applied"],
        [6, "good-2", "applied"],
    ]


def test_seeded_changes_per_key(cap: Any) -> None:
    """300 seeded rows at version 5, quantity i % 50 + 1; changes for the first 60: i % 3 == 0 is
    version 6 with quantity + 1, 1 is the same row again, 2 is version 4."""
    s = cap["seeded"]
    assert s["outcomes"] == [["applied", 20], ["duplicate", 20], ["stale", 20]]
    rows = {(r[0], r[1]): r[2:] for r in s["rows"]}
    assert len(rows) == 300
    for i in range(300):
        key = (f"S{101 + i // 10}", f"item-{i % 10:02d}")
        changed = i < 60 and i % 3 == 0
        assert rows[key] == [i % 50 + 1 + changed, 5 + changed, False], key


def test_estimate(cap: Any) -> None:
    # 200 x 3,000 current rows; 50,000 x 24 x 7 before-images
    assert cap["estimate"]["current_rows"] == 600_000
    assert cap["estimate"]["before_image_rows"] == 8_400_000
