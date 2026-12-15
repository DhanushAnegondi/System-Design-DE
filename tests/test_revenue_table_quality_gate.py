"""G12 revenue table quality gate: the SQL the sheet prints, run on a real in-process DuckDB.

Expected values are worked by hand from the seed in content/claims/g12.md: day 2026-11-28 has 300
charges of 420 pence and 5 refunds of minus 420 pence (305 lines, 126,000 - 2,100 = 123,900 pence).
"""

import re
import sys
from pathlib import Path
from typing import Any

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "revenue-table-quality-gate"
DATA = ROOT / "data" / "revenue-table-quality-gate"

import capture_revenue_table_quality_gate as capture_g12  # noqa: E402

from sdde import revenue_gate as rg  # noqa: E402

ZERO = dict.fromkeys(rg.CHECKS, 0)
NOTHING: dict[str, Any] = {"publication": [0, None, None], "revenue": [], "outbox": []}
PUBLISHED: dict[str, Any] = {
    "publication": [1, "a1", "p1"],
    "revenue": [["GBP", 305, 123900]],
    "outbox": [["p1", 1, None]],
}
DAY = "2026-11-28"


def case(name: str) -> dict[str, Any]:
    return rg.CASES[name]()


def refused(name: str, gate: dict[str, int]) -> None:
    assert case(name) == {"gate": gate, "state": NOTHING, "deadline": [DAY]}


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "g12.md").read_text("utf-8")
    blocks = re.findall(r"```sql\n(.*?)```", sheet, re.S)
    assert len(blocks) == 4
    for name, block in zip(("gate", "publish", "deadline", "difference"), blocks, strict=True):
        file = " ".join((SQL / f"{name}.sql").read_text("utf-8").split())
        assert file == " ".join(block.split()), name


def test_the_seed_is_305_lines_and_123900_pence() -> None:
    assert len(rg.LINES) == 305
    assert sum(1 for line in rg.LINES if line[1] == "refund") == 5
    assert sum(line[3] or 0 for line in rg.LINES) == 300 * 420 - 5 * 420 == 123_900


def test_attempt_1_drops_the_refunds_and_finance_sees_not_published() -> None:
    # 300 charges only: 5 refund lines missing; GBP 300 lines / 126,000 vs ledger 305 / 123,900
    refused("attempt_1_drops_refunds", {**ZERO, "missing_lines": 5, "control_totals": 1})


def test_attempt_2_passes_and_publishes_once() -> None:
    assert case("attempt_2_correct") == {"gate": ZERO, "state": PUBLISHED, "deadline": []}


def test_cancelling_errors_leave_totals_equal_but_fail_the_line_checks() -> None:
    # 420 + 420 stored as 840 + 0: same sum, two changed lines, the zero charge breaks the sign rule
    refused("cancelling_errors", {**ZERO, "changed_lines": 2, "sign_rule": 1})


def test_a_short_manifest_agrees_with_a_short_load_but_not_the_ledger() -> None:
    refused("short_manifest", {**ZERO, "control_totals": 1})  # 304 vs 305 lines for GBP


def test_repeated_extra_and_wrong_currency_lines_fail_the_matching_checks() -> None:
    refused("repeated_line", {**ZERO, "repeated_lines": 1, "control_totals": 1})  # 306 vs 305
    refused("extra_line", {**ZERO, "extra_lines": 1, "control_totals": 1})
    # GBP 304 vs 305 is one row; the EUR line has no control row: a second
    refused("wrong_currency", {**ZERO, "changed_lines": 1, "control_totals": 2})


def test_no_control_total_fails_the_sixth_check() -> None:
    # 305 GBP lines staged: one unmatched GBP row from the join, plus 1 for the empty control
    refused("no_control_total", {**ZERO, "control_totals": 2})
    # nothing staged: no join row, only the +1 for the empty control
    refused("no_control_total_empty_staging", {**ZERO, "missing_lines": 305, "control_totals": 1})


def test_unknown_counts_as_failing() -> None:
    # a NULL amount: the rule is unknown (IS NOT TRUE), the compare is distinct, the sum is short
    refused("null_amount", {**ZERO, "changed_lines": 1, "sign_rule": 1, "control_totals": 1})


def test_publish_refuses_a_missing_result_and_a_missing_gate() -> None:
    assert case("no_results") == {"gate": {}, "state": NOTHING, "deadline": [DAY]}
    five = case("five_results")
    assert len(five["gate"]) == 5 and set(five["gate"].values()) == {0}  # all five pass
    assert (five["state"], five["deadline"]) == (NOTHING, [DAY])  # still refused


def test_a_day_with_no_money_publishes_an_explicit_zero() -> None:
    assert case("zero_day") == {
        "gate": ZERO,
        "state": {
            "publication": [1, "a1", "p1"],
            "revenue": [["GBP", 0, 0]],
            "outbox": [["p1", 1, None]],
        },
        "deadline": [],
    }


def test_a_gate_rerun_of_the_same_attempt_does_nothing() -> None:
    # the first run wrote six zeros; the rerun runs on an emptied staging, would count 305 missing
    # lines, and writes nothing: no key error, the first six stand, publish goes on
    assert case("gate_rerun") == {
        "first": ZERO,
        "after_rerun": ZERO,
        "rows": 6,
        "state": PUBLISHED,
    }


def test_staging_changed_after_the_gate_cannot_reach_readers() -> None:
    assert case("staging_changed_after_gate") == {"gate": ZERO, "state": PUBLISHED}


def test_rerun_after_commit_with_staging_gone_changes_nothing() -> None:
    assert case("rerun_after_commit") == {"first": PUBLISHED, "after_rerun": PUBLISHED}


def test_a_reused_publish_id_writes_a_second_notice_so_every_call_needs_a_new_id() -> None:
    con = rg.published_revision_1()
    rg.publish(con, "a1", "p1")  # a retry that reuses p1: the later statements run again
    assert rg.state(con) == {**PUBLISHED, "outbox": [["p1", 1, None], ["p1", 1, None]]}


def test_a_reused_publish_id_cannot_copy_an_unpublished_revision_into_revenue() -> None:
    con = rg.published_revision_1()
    rg.close(con, 2, rg.REV2)  # revision 2 is closed, with no gate results and no approval
    rg.publish(con, "a2", "p1", 2)  # the refused UPDATE leaves p1 on the row
    assert rg.state(con)["publication"] == PUBLISHED["publication"]
    assert rg.state(con)["revenue"] == PUBLISHED["revenue"]  # 305 lines, not revision 2's 306


def test_a_rollback_before_commit_leaves_the_old_state_and_a_retry_publishes() -> None:
    gone: dict[str, Any] = {"publication": None, "revenue": [], "outbox": []}
    assert case("rollback_before_commit") == {
        "after_rollback": gone,
        "after_retry": {**PUBLISHED, "publication": [1, "a1", "p2"], "outbox": [["p2", 1, None]]},
    }


def test_an_older_or_equal_revision_is_refused() -> None:
    older = case("older_revision")
    assert older["after_revision_2"]["publication"] == [2, "a2", "p2"]
    assert older["after_revision_1"] == older["after_revision_2"]  # revision 1 is not newer
    same = case("same_revision_fixed_attempt")
    assert same["gate"] == ZERO  # the fixed attempt passes its gate
    assert same["state"] == PUBLISHED  # and is still refused: revision 1 is not newer than 1


def test_a_restatement_needs_an_approval_for_the_attempt_and_the_current_revision() -> None:
    # revision 2 adds a 6th refund line: 306 lines, 123,900 - 420 = 123,480
    rev2 = [["GBP", 306, 123480]]
    without = case("restatement_without_approval")
    assert without["gate"] == ZERO
    assert without["difference"] == [
        [1, "GBP", 123900, 123480]
    ]  # published revision 1 in the query
    assert without["state"] == PUBLISHED  # refused: no approval
    approved = case("restatement_approved")
    assert approved["state"] == {
        "publication": [2, "a2", "p2"],
        "revenue": rev2,
        "outbox": [["p1", 1, None], ["p2", 2, None]],
    }
    assert case("approval_for_another_attempt")["state"] == PUBLISHED


def test_a_stale_approval_no_longer_passes() -> None:
    stale = case("stale_approval")
    # a2 and a3 are both approved as replacing revision 1; a2 publishes, then a3 is refused
    assert stale["after_a2"]["publication"] == [2, "a2", "p2"]
    assert stale["after_a3"] == stale["after_a2"]
    # revision 3: 307 lines, 123,900 - 2 x 420 = 123,060, once the approval names revision 2
    assert stale["after_new_approval"] == {
        "publication": [3, "a3", "p4"],
        "revenue": [["GBP", 307, 123060]],
        "outbox": [["p1", 1, None], ["p2", 2, None], ["p4", 3, None]],
    }


def test_the_difference_names_the_published_revision() -> None:
    assert case("difference_first_day") == [[None, "GBP", None, 123900]]


def test_the_difference_shows_what_publish_would_write() -> None:
    # revision 2 is a day with no money: the control row is (GBP, 0, 0) and nothing is staged
    con = rg.published_revision_1()
    rg.close(con, 2, [])
    assert rg.difference(con, 2) == [[1, "GBP", 123900, 0]]  # zero, not missing
    # staging changed after the gate does not change what the approver reads
    con.execute("UPDATE staged_lines SET amount_minor = 999")
    assert rg.difference(con, 1) == [[1, "GBP", 123900, 123900]]


def test_an_unpublished_day_is_listed_and_a_published_one_is_not() -> None:
    assert case("attempt_1_drops_refunds")["deadline"] == [DAY]
    assert case("attempt_2_correct")["deadline"] == []


def test_money_is_bigint_and_a_ten_times_day_does_not_overflow_integer() -> None:
    assert 2_000_000 * 420 == 840_000_000 < 2_147_483_647 < 8_400_000_000 == 20_000_000 * 420
    big = case("ten_times")
    assert big["gate"] == ZERO
    assert big["state"]["revenue"] == [["GBP", 20, 8_400_000_000]]
    assert big["types"] == {"amount_minor": "BIGINT", "total_minor": "BIGINT"}
    assert big["integer_rejects_total"] is True


def test_a_region_gate_runs_when_billing_closes_a_control_total_per_region() -> None:
    regions = case("regions")
    # north: 150 charges and 3 refunds = 147 x 420; south: 150 charges and 2 refunds = 148 x 420
    assert regions["north"]["state"]["revenue"] == [["GBP", 153, 61740]]
    assert regions["south"]["state"]["revenue"] == [["GBP", 152, 62160]]
    assert regions["north"]["gate"] == regions["south"]["gate"] == ZERO
    assert regions["world"] == {"lines": 305, "total_minor": 123900}  # known only when both exist
    # against the day's control total alone, half the lines have nothing right to compare with
    assert regions["half_against_day_total"] == {**ZERO, "missing_lines": 152, "control_totals": 1}


def test_a_doubled_manifest_line_fails_at_billing() -> None:
    con = rg.seeded()
    with pytest.raises(duckdb.ConstraintException):
        con.execute("INSERT INTO manifest_lines VALUES (DATE '2026-11-28', 1, 'l001', 'GBP', 420)")


def test_the_gate_result_key_would_refuse_a_rerun_without_on_conflict() -> None:
    con = rg.seeded()
    rg.stage(con, "a1", rg.LINES)
    rg.gate(con, "a1")
    stripped = (
        (SQL / "gate.sql")
        .read_text("utf-8")
        .replace("ON CONFLICT (attempt_id, check_name) DO NOTHING", "")
    )
    with pytest.raises(duckdb.ConstraintException):
        con.execute(stripped, {"attempt": "a1", "day": rg.DAY, "revision": 1})


def test_rerun_writes_the_same_committed_bytes() -> None:
    out = capture_g12.capture()
    assert out == capture_g12.capture()
    for name, key in (("gate.json", "gate"), ("edge-cases.json", "edge_cases")):
        assert (DATA / name).read_bytes() == capture_g12.dump(out[key]).encode(), name
    assert out["gate"]["engine"] == "DuckDB v2.0.1"
