"""P06 capture (PyIceberg 0.12.0): late readings into published days.

Daily rows are [day, readings, max_temp]; revision rows [day, revision, readings, max_temp].
Expected values are the claim sheet's practice and worked answer, typed by hand. SDDE_CAPTURE:
mutant copy.
"""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p06" / "captured" / "capture.json"

D1, D2, D3 = "2026-07-01", "2026-07-02", "2026-07-03"
AFTER_B2 = [[D1, 2, 4.0], [D2, 2, 4.5]]
DROP = [*AFTER_B2, [D3, 1, 3.0]]
LOOKBACK = [[D1, 2, 4.0], [D2, 3, 5.0], [D3, 1, 3.0]]
REOPEN = [[D1, 3, 9.0], [D2, 3, 5.0], [D3, 1, 3.0]]
REVISIONS = [
    [D1, 1, 2, 4.0],
    [D1, 2, 3, 9.0],
    [D2, 1, 2, 4.5],
    [D2, 2, 3, 5.0],
    [D3, 1, 1, 3.0],
]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_version_and_drop_the_naive_job(cap: Any) -> None:
    assert cap["versions"]["pyiceberg"] == "0.12.0"
    drop = cap["rules"]["drop"]
    assert [b["daily"] for b in drop["batches"]] == [[AFTER_B2[0]], AFTER_B2, DROP]
    assert drop["set_aside"] == ["r6", "r7"]


def test_lookback_and_reopen(cap: Any) -> None:
    assert cap["rules"]["lookback"]["batches"][2]["daily"] == LOOKBACK
    # raw holds three readings for the first day; the lookback did not reach it.
    assert cap["rules"]["lookback"]["batches"][2]["raw_per_day"] == {D1: 3, D2: 3, D3: 1}
    reopen = cap["rules"]["reopen"]
    assert reopen["batches"][2]["daily"] == REOPEN
    assert reopen["batches"][2]["raw_per_day"] == {D1: 3, D2: 3, D3: 1}
    assert reopen["batches"][2]["days"] == [D1, D2, D3]


def test_revision_and_b4(cap: Any) -> None:
    assert cap["rules"]["revision"]["batches"][2]["revisions"] == REVISIONS
    assert cap["b4"]["reopen"]["daily"] == [[D1, 4, 10.0], *REOPEN[1:]]
    assert cap["b4"]["revision"]["revisions"] == [*REVISIONS[:2], [D1, 3, 4, 10.0], *REVISIONS[2:]]


def test_only_the_touched_day_gets_a_new_file(cap: Any) -> None:
    before, after = cap["b4"]["reopen"]["files_before"], cap["b4"]["reopen"]["files_after"]
    assert sorted(before) == sorted(after) == [D1, D2, D3]
    assert before[D1] != after[D1]
    assert (before[D2], before[D3]) == (after[D2], after[D3])


def test_old_snapshot_shows_first_published(cap: Any) -> None:
    assert cap["snapshot_after_b2"]["scanned_after_b3"] == AFTER_B2


def test_resends(cap: Any) -> None:
    again = cap["resend"]
    assert again["b3_again"]["daily"] == REOPEN
    assert again["b3_again"]["appended"] == []
    assert again["b3_again_revision"]["revisions"] == REVISIONS
    assert again["b1_after_b3"]["daily"] == REOPEN
    conflict = again["changed_content"]
    assert "r2" in conflict["error"]
    assert conflict["after"] == conflict["before"]
    assert conflict["before"]["daily"] == AFTER_B2
    twice = again["conflict_inside_batch"]
    assert "r9" in twice["error"] and twice["after"] == twice["before"]


def test_reader_between_the_two_commits(cap: Any) -> None:
    between = cap["between_commits"]
    assert between["raw_per_day"] == {D1: 3, D2: 3, D3: 1}
    assert between["daily"] == AFTER_B2


def test_crash_then_retry_from_input_days(cap: Any) -> None:
    crash = cap["crash"]["days_from_input"]
    assert crash["after_crash"]["daily"] == AFTER_B2
    assert crash["retry"]["appended"] == []
    assert crash["retry"]["daily"] == REOPEN


def test_crash_then_retry_from_appended_days(cap: Any) -> None:
    crash = cap["crash"]["days_from_appended"]
    assert crash["retry"]["appended"] == []
    # Nothing was appended, so no day is recomputed: the third day is missing too.
    assert crash["retry"]["daily"] == AFTER_B2


def test_empty_recompute_names_no_partition(cap: Any) -> None:
    e = cap["empty_recompute"]
    assert e["after"] == e["before"] and len(e["before"]) == 1


def test_estimate(cap: Any) -> None:
    # 10,000 sensors x 1,440 minutes; x 30 days; x 3 or 3.5 days x 24 runs.
    assert cap["estimate"] == {
        "readings_per_day": 14_400_000,
        "rows_for_30_old_days": 432_000_000,
        "three_full_days_hourly": 1_036_800_000,
        "three_and_a_half_days_hourly": 1_209_600_000,
    }
