"""M3 capture. Expected values are worked by hand from the fixed input in scripts/capture_saas.py.

Accounts: 1001 monthly 15.00 per seat, 10 seats, +2 at 07-31 23:59:59, +3 at 08-01 00:00:00.
1002 annual 100.00 per seat a year, 10 seats. 1003 team, 0 seats. 1004-1017 start with 5 seats
and add 1 on 07-10 and 1 on 07-20."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "saas" / "captured" / "capture.json"
MONTHS = [20260731, 20260831, 20260930]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_row_counts(cap: Any) -> None:
    assert cap["row_counts"] == {
        "app_account": 20,
        "billing_customer": 18,
        "approved_match": 16,
        "dim_plan": 3,
        "account_registry": 22,
        "key_map": 38,
        "dim_account": 27,
        "dim_date": 92,
        "fct_plan_change": 8,
        "fct_seat_change": 30,
        "fct_invoice": 40,
        "fct_mrr_month": 60,
    }


def test_source_clash_and_matching(cap: Any) -> None:
    q = cap["queries"]
    clash = q["source_clash"]["rows"]
    assert [r[:2] for r in clash] == [["app", "1001"], ["billing", "1001"]]
    assert clash[0][2] != clash[1][2]
    matching = q["matching"]
    assert len(matching["pairs"]) == 16
    assert all(same for _, _, same in matching["pairs"])
    assert matching["review"] == [
        ["app", "1017", "domain_candidate"],
        ["app", "1018", "shared_mail_domain"],
        ["app", "1019", "no_domain"],
        ["billing", "1001", "domain_candidate"],
        ["billing", "7018", "shared_mail_domain"],
    ]
    assert matching["distinct_ids"] == 22


def test_identity_rerun_and_conflicts(cap: Any) -> None:
    rerun = cap["identity"]["rerun"]
    assert rerun["unchanged"] and rerun["outcomes_returned"] == rerun["outcomes_stored"] > 0
    new = cap["identity"]["same_input_new_batch"]
    assert new == {"outcomes": ["duplicate"], "unchanged": True}
    c = cap["identity"]["conflicts"]
    assert c["other_account"] == {"outcome": "conflict", "link_kept": True, "held": 1}
    assert c["batch_reused"] == {"outcome": "batch_rejected", "unchanged": True}
    assert c["stale"]["outcome"] == "stale" and c["stale"]["revision_kept"]
    assert c["same_revision"]["outcome"] == "conflict" and c["same_revision"]["revision_kept"]
    assert c["delete"] == {"outcome": "applied", "deleted_at_set": True, "versions_kept": True}
    assert c["older_upsert"] == {"outcome": "after_delete", "still_deleted": True}
    assert c["higher_revision"] == {"outcome": "applied", "revision": 3}
    assert c["delete_replay"] == "duplicate"
    assert c["older_after_delete"] == "stale"
    assert c["unmapped_delete"] == {"outcome": "unknown_key", "unchanged": True}


def test_refused_fact_keeps_no_new_link(cap: Any) -> None:
    assert cap["refused_new_link"] == {
        case: {"outcome": case, "unchanged": True}
        for case in ("no_version", "overlap", "inactive_link")
    }


def test_closed_months_stay(cap: Any) -> None:
    assert cap["mrr_first_build"] == ["built"] * 3
    assert cap["closed_inputs"] == {
        "seat": "closed_month",
        "plan": "closed_month",
        "before_window": "out_of_window",
        "after_window": "out_of_window",
        "profile": "late_change",
        "rebuild": ["unchanged"] * 3,
        "rows_identical": True,
    }
    assert cap["negative_seats"] == "failed"


def test_mrr_plan_price_and_version_per_month(cap: Any) -> None:
    rows = {(r[0], r[1]): r[2:] for r in cap["queries"]["mrr"]["rows"]}
    versions = cap["queries"]["dim_versions"]["rows"]
    for (account, month), (seats, mrr, plan, price, key) in rows.items():
        n = int(account)
        if account == "1002":
            expected = ("annual", "100.00")
        elif n >= 1018 or 1007 <= n <= 1013 or (account == "1006" and month > 20260731):
            expected = ("starter", "8.00")  # 1006 changes at 08-01 00:00:00, after July closes
        else:
            expected = ("team", "15.00")
        assert (plan, price) == expected, (account, month)
        if account != "1002":
            assert float(mrr) == seats * float(price), (account, month)
        close = f"{month // 10000}-{month // 100 % 100:02d}-{month % 100:02d} 23:59:59"
        covering = [v[0] for v in versions if v[1] == account and v[2] <= close < v[3]]
        assert covering == [key], (account, month)
    # 1004 has two versions inside July; the month end uses the second.
    assert rows["1004", 20260731][4] == [v[0] for v in versions if v[1] == "1004"][1]


def test_rollback_and_lost_reply(cap: Any) -> None:
    r = cap["rollback"]
    assert r["identity_seen_by_other_session"] == {"load_batch": 0, "registry": 0, "key_map": 0}
    assert r["identity_rerun_outcomes"] == 37
    assert r["fact_seen_by_other_session"] == {"load_batch": 0, "registry": 21, "key_map": 37}
    lost = r["lost_reply"]
    assert lost["unchanged"] and lost["outcomes_per_input"] == 1 and lost["returned_stored"]


def test_fact_replay(cap: Any) -> None:
    f = cap["fact_replay"]
    assert f["same_invoice"] == {"outcome": "duplicate", "unchanged": True}
    assert f["other_key"] == {
        "outcome": "conflict",
        "unchanged": True,
        "original_batch_outcome": "accepted",
    }
    assert f["closed_month"] == {"outcome": "closed_month", "unchanged": True}
    assert cap["source_delete"] == {
        "after": "inactive_link",
        "before": "accepted",
        "same_account": True,
    }


def test_time_lookup(cap: Any) -> None:
    t = cap["time_lookup"]
    first, second = t["version_keys"]
    assert first != second
    assert t["late_old"] == {"outcome": "accepted", "account_key": first}
    assert t["boundary"] == {"outcome": "accepted", "account_key": second}
    assert t["gap"] == {"outcome": "no_version", "account_key": None}
    assert t["overlap"] == {"outcome": "overlap", "account_key": None}


def test_inferred_member(cap: Any) -> None:
    m = cap["inferred"]
    fill = m["same_period"]
    assert fill["fact_key_before"] == fill["fact_key_after"] == fill["filled_key"]
    assert fill["versions"] == [
        ["0001-01-01 00:00:00", "2026-07-10 00:00:00", True, None],
        ["2026-07-10 00:00:00", "9999-12-31 00:00:00", False, "Quill Labs"],
    ]
    assert m["late_before"]["account_key"] != fill["filled_key"]
    assert m["late_before"]["inferred"] is True and m["late_before"]["name"] is None
    later = m["later_profile"]
    assert later["fact_on_inferred"] is True
    assert later["versions"] == [
        ["0001-01-01 00:00:00", "2026-08-01 00:00:00", True, None],
        ["2026-08-01 00:00:00", "9999-12-31 00:00:00", False, "Later Co"],
    ]
    assert m["both_sides"] == {"outcome": "late_change", "versions": 1}


def test_unknown_and_reconciliation(cap: Any) -> None:
    assert cap["queries"]["unknown_count"]["rows"] == [["F-1", 1]]
    assert cap["queries"]["reconcile"]["rows"] == []


def test_bus_matrix(cap: Any) -> None:
    got = {tuple(r) for r in cap["queries"]["bus_matrix"]["rows"]}
    assert {tuple(r) for r in cap["queries"]["bus_matrix_swapped"]["rows"]} != got
    account = ("account_key", "dim_account", "account_key", "account")
    assert got == {
        ("fct_plan_change", "date_key", "dim_date", "date_key", "date"),
        ("fct_plan_change", *account),
        ("fct_plan_change", "previous_plan_key", "dim_plan", "plan_key", "previous_plan"),
        ("fct_plan_change", "new_plan_key", "dim_plan", "plan_key", "new_plan"),
        ("fct_seat_change", "date_key", "dim_date", "date_key", "date"),
        ("fct_seat_change", *account),
        ("fct_invoice", "date_key", "dim_date", "date_key", "date"),
        ("fct_invoice", "month_end_key", "dim_date", "date_key", "month_end"),
        ("fct_invoice", *account),
        ("fct_invoice", "plan_key", "dim_plan", "plan_key", "plan"),
        ("fct_mrr_month", "month_end_key", "dim_date", "date_key", "month_end"),
        ("fct_mrr_month", *account),
        ("fct_mrr_month", "plan_key", "dim_plan", "plan_key", "plan"),
    }


def test_mrr_per_account_month(cap: Any) -> None:
    rows = {(r[0], r[1]): (r[2], r[3]) for r in cap["queries"]["mrr"]["rows"]}
    assert len(rows) == 60
    expected = {
        "1001": [(12, "180.00"), (15, "225.00"), (15, "225.00")],  # 12 x 15, 15 x 15
        "1002": [(10, "83.33")] * 3,  # 10 x 100 / 12
        "1003": [(0, "0.00")] * 3,
    }
    for account, months in expected.items():
        assert [rows[account, m] for m in MONTHS] == months, account
    for account in range(1004, 1018):
        assert [rows[str(account), m][0] for m in MONTHS] == [7, 7, 7], account
    assert cap["mrr_build"] == {
        "rebuild": "unchanged",
        "differing": "failed",
        "rows_unchanged": True,
    }
    assert cap["tie"] == "8.34"
    wrong = dict((r[0], r[1]) for r in cap["queries"]["mrr_sum_wrong"]["rows"])
    assert wrong["1001"] == "630.00"  # 180 + 225 + 225


def test_drill_across(cap: Any) -> None:
    rows = {(r[0], r[1]): r[2:] for r in cap["queries"]["drill_across"]["rows"]}
    assert len(rows) >= 60
    july = 20260731
    rows = {k: v[:4] for k, v in rows.items()}
    assert rows["1001", july] == ["180.00", 12, "both", "15.00"]
    assert rows["1002", july] == ["1000.00", 10, "both", "100.00"]
    assert rows["1003", july] == ["15.00", 0, "both", None]
    assert rows["1004", july] == ["120.00", 7, "both", "17.14"]  # 105 + 15 over 7
    assert rows["1005", july] == ["0.00", 7, "both", "0.00"]
    assert rows["1017", july] == [None, 7, "seats_only", None]
    billed_only = [r for r in cap["queries"]["drill_across"]["rows"] if r[4] == "billed_only"]
    # The early billing-only account, billing's own 1001, and the invoice on the Unknown row.
    assert sorted((r[2] for r in billed_only), key=float) == ["12.00", "40.00", "56.00"]
    assert [r[2] for r in billed_only if r[6] is None] == ["12.00"]  # no account ID


def test_broken_drill_across_repeats_rows(cap: Any) -> None:
    broken = cap["queries"]["drill_across_broken"]
    assert broken["per_invoice"] == [
        ["1004", "INV-0004", 2, "210.00"],  # 105 twice
        ["1004", "INV-0005", 2, "30.00"],
        ["1005", "INV-0006", 2, "180.00"],
        ["1005", "INV-0007", 2, "-180.00"],
    ]
    assert broken["per_account"] == [["1004", 4, "240.00"], ["1005", 4, "0.00"]]
