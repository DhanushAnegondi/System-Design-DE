"""P17 job sequencing, a simulation. Expected values typed by hand from content/claims/p17.md."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p17" / "captured" / "capture.json"
V1 = (3, {"A": 2, "B": 1})
V2 = (4, {"A": 2, "B": 2})


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def case(cap: Any, name: str) -> tuple[str, int, int, dict[str, int]]:
    row = next(c for c in cap["cases"] if c["case"] == name)
    return row["result"], row["version"], row["facts"], row["totals"]


def test_minutes_repeated_and_emails_per_failure(cap: Any) -> None:
    assert cap["kind"] == "simulation"
    got = {
        f["fail_at"]: (
            f["one_task"]["repeated_minutes"],
            f["one_task"]["emails"],
            f["five_tasks"]["repeated_minutes"],
            f["five_tasks"]["emails"],
        )
        for f in cap["failures"]
    }
    # pull 20, load 10, facts 30, totals 5, report 1; the report failure comes after the send.
    assert got == {
        "load": (30, 1, 10, 1),
        "facts": (60, 1, 30, 1),
        "totals": (65, 1, 5, 1),
        "report": (66, 2, 1, 1),
    }


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("run_v1", ("applied", 1, *V1)),
        ("same_v1_again", ("duplicate", 1, *V1)),
        ("crash_before_commit_v2", ("crashed", 1, *V1)),
        ("rerun_v2", ("applied", 2, *V2)),
        ("retry_after_commit_v2", ("duplicate", 2, *V2)),
        ("older_version_new_attempt", ("stale", 2, *V2)),
        ("v2_other_content", ("conflict", 2, *V2)),
        ("older_attempt_same_v2", ("stale", 2, *V2)),
    ],
)
def test_fixed_input_rows(cap: Any, name: str, expected: tuple[Any, ...]) -> None:
    assert case(cap, name) == expected


def test_two_writers_the_slower_older_one_loses(cap: Any) -> None:
    # v3 adds r5 at A.
    race = cap["race"]
    assert (race["a_read"], race["b"], race["a_commit"], race["a_reread"]) == (
        "applied",
        "applied",
        "lost",
        "stale",
    )
    assert (race["version"], race["facts"], race["totals"]) == (3, 5, {"A": 3, "B": 2})


def test_email_key(cap: Any) -> None:
    got = {m["case"]: m["emails"] for m in cap["mail"]}
    assert got == {
        "retry_after_record": 1,
        "crash_before_record_service_checks_key": 1,
        "crash_before_record_no_key_check": 2,
        "changed_report_new_version": 2,
    }


def test_estimates(cap: Any) -> None:
    assert cap["estimate"] == {
        "total_minutes": 66,
        "slack_at_1x": 294,
        "run_at_5x": 330,
        "slack_at_5x": 30,
        "repeat_facts_on_at_5x": 180,
        "run_at_10x": 660,
        "final_failure_minutes": 100,
    }


def test_a_fixed_step_publishes_only_under_a_higher_fix_number(cap: Any) -> None:
    # The old code put r4 at A; the fixed code puts it at B, from the same input version 2.
    old, new = {"A": 3, "B": 1}, {"A": 2, "B": 2}
    got = [(f["case"], f["result"], f["input"], f["fix"], f["totals"]) for f in cap["fix"]["cases"]]
    assert got == [
        ("fixed_code_same_fix_number", "conflict", 2, 0, old),
        ("stopped_before_commit", "crashed", 2, 0, old),
        ("older_input_new_attempt", "stale", 2, 0, old),
        ("fixed_rerun", "applied", 2, 1, new),
        ("late_old_attempt", "stale", 2, 1, new),
        ("newer_input_old_fix_number", "stale", 2, 1, new),
        ("same_rows_fix_number_2", "applied", 2, 2, new),
    ]


def test_the_result_version_rises_only_when_rows_change(cap: Any) -> None:
    # facts result version, totals answer, totals result version (= report version), emails so far.
    got = [
        (d["after"], d["facts_version"], d["totals_answer"], d["report_version"], d["emails"])
        for d in cap["fix"]["downstream"]
    ]
    assert got == [
        ("old_code_run", 1, "applied", 1, 1),
        ("fixed_rerun", 2, "applied", 2, 2),
        ("same_rows_fix_number_2", 2, "duplicate", 2, 2),
    ]
