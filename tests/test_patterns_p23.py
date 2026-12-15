"""P23 row and column access, PostgreSQL 16. Expected values typed by hand from the fixture."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import pgcapture as pg

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p23" / "captured" / "capture.json"
CARDS = ROOT / "sql" / "patterns" / "p23" / "cards.sql"
Z1, Z2 = ["r1", "r2", "r3"], ["r4", "r5"]
ALL = Z1 + Z2
DENIED = "permission denied for"
ROW_POLICY = 'new row violates row-level security policy for table "rides"'
WOULD_FILTER = 'query would be affected by row-level security policy for table "rides"'
FIRST = [["z1", 3, True], ["z3", 0, True], ["z4", 7, False]]
SECOND = [["z1", 3, True], ["z2", 2, True], ["z3", 0, True], ["z4", 7, False]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def refused(out: Any, code: str, message: str) -> None:
    assert out["sqlstate"] == code, out
    assert message in out["message"], out


def test_engine_and_isolation(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["isolation"] == "read committed"


def test_default_deny_and_request_zone(cap: Any) -> None:
    s = cap["request"]
    assert s["before_row_security"] == ALL
    assert s["enabled_no_policy"] == []
    assert (s["z1"], s["z2"], s["nothing"]) == (Z1, Z2, [])


def test_transaction_local_and_session_values(cap: Any) -> None:
    s = cap["pool"]
    assert s["after_local"] == []
    assert (s["session_z1"], s["local_z2"], s["session_again"]) == (Z1, Z2, Z1)
    assert s["api_sets_z2"] == Z2  # the setting alone is not a boundary


def test_analyst_mapping_revocation(cap: Any) -> None:
    s = cap["analyst"]
    assert s["before"] == Z1
    refused(s["write_mapping"], "42501", DENIED)
    assert s["new_statement"] == []
    assert s["old_snapshot"] == Z1
    assert s["sessions_left"] == 0


def test_with_check_aborts_the_move(cap: Any) -> None:
    s = cap["with_check"]
    refused(s["move_r1"], "42501", ROW_POLICY)
    assert s["r1_after"] == [["z1", 10]]
    assert s["update_r4"] == 0


def test_view_owner_and_invoker(cap: Any) -> None:
    s = cap["view"]
    assert (s["api_definer"], s["api_invoker"]) == (5, 3)
    assert s["view_only_definer"] == 5
    refused(s["view_only_invoker_ungranted"], "42501", DENIED)
    assert s["view_only_granted"] == 3


def test_owner_under_force(cap: Any) -> None:
    s = cap["force"]
    assert s["owner_view_rows"] == 0
    assert s["owner_update"] == 0
    refused(s["owner_update_row_security_off"], "42501", "row-level security")


def test_permissive_restrictive_and_missing_to(cap: Any) -> None:
    s = cap["policies"]
    assert s["without_to"] == ["r1", "r2", "r3", "r4"]
    assert s["api_after_to"] == Z1
    assert s["support"] == ["r1", "r4"]
    assert s["with_restrictive"] == ["r1"]
    assert s["restrictive_only"] == []


def test_column_privileges(cap: Any) -> None:
    s = cap["columns"]
    for name in ("star", "email", "email_filter"):
        refused(s[name], "42501", DENIED)
    assert s["count_by_zone"] == [["z1", 3]]
    assert s["view_email"]["sqlstate"] == "42703"
    assert s["column_revoke_only"] == 3  # the table grant still reads rider_email


@pytest.mark.parametrize("path", ["through_group", "through_public"])
def test_another_grant_survives_until_revoked(cap: Any, path: str) -> None:
    s = cap["columns"][path]
    assert s["readable"] == 3
    refused(s["after_revoke"], "42501", DENIED)


def test_loader_policy_and_privilege_are_separate(cap: Any) -> None:
    s = cap["loader"]
    assert s["after_rollout"]["row_count"] == 2  # the rollout already holds the loader's policy
    assert s["insert_only_plain"] == 1
    refused(s["insert_only_conflict"], "42501", ROW_POLICY)
    assert (s["first_load"], s["second_load"]) == (2, 0)
    refused(s["update_not_granted"], "42501", DENIED)
    refused(s["conflict_without_select"], "42501", DENIED)


def test_two_loaders_and_an_aborted_file(cap: Any) -> None:
    s = cap["loader_race"]
    assert s["waiting"] == "transactionid"
    assert (s["first_inserted"], s["second_inserted"], s["rows"]) == (2, 0, 2)
    assert (s["after_abort"], s["rerun"]) == (0, 2)


def test_who_bypasses_and_the_guard(cap: Any) -> None:
    s = cap["bypass"]
    assert s["report_plain"] == 0
    assert s["owner_member"] == 5  # a member of the owner role sees every zone
    for name in ("plain_off", "plain_off_allow_all"):
        refused(s[name], "42501", WOULD_FILTER)
    assert s["plain_off_disabled_table"] == 1  # row security disabled: the setting does not notice
    assert (s["report"], s["member"], s["member_after_set_role"]) == (5, 0, 5)


def test_totals_need_their_own_policy(cap: Any) -> None:
    assert cap["totals"] == {"without_policy": ["z1", "z2"], "with_policy": ["z1"]}


def test_publish_takes_one_set_and_marks_missing(cap: Any) -> None:
    s = cap["publish"]["paused"]
    assert s["late_loaded"] == 2
    assert s["first"] == FIRST  # z2 landed after the set was taken
    assert s["first_missing"] == ["z2", "z4"]
    assert s["second"] == SECOND
    assert s["second_missing"] == ["z4"]


def test_second_publish_waits_on_the_advisory_lock(cap: Any) -> None:
    s = cap["publish"]["two_runners"]
    assert s["waiting"] == {"locktype": "advisory", "blocked_by_first": True}
    assert s["rows"] == FIRST


def test_aborted_publish_keeps_the_old_totals(cap: Any) -> None:
    s = cap["publish"]["aborted"]
    assert s["inside"] == [["z4", 7, True]]  # z1 deleted, not yet inserted
    assert s["outside"] == [["z1", 3, True], ["z4", 7, True]]
    assert s["after"] == [["z1", 3, True], ["z4", 7, True]]


def test_job_with_hidden_rows_errors_and_keeps_the_total(cap: Any) -> None:
    s = cap["publish"]["hidden_job"]
    assert s["total"] == [["z1", 3, True]]
    refused(s["run"], "42501", WOULD_FILTER)


def test_unique_key_and_with_check(cap: Any) -> None:
    s = cap["unique"]
    refused(s["single_column"], "23505", 'unique constraint "rides_pkey"')
    assert s["composite"] == 1
    refused(s["other_zone"], "42501", ROW_POLICY)


def test_aborted_rollout_leaves_nothing(cap: Any) -> None:
    assert cap["rollout_aborted"] == {"policies": 0, "row_security": False}


def test_zone_index_changes_the_plan_not_the_rows(cap: Any) -> None:
    s = cap["plan"]
    before, after = s["without_zone_index"], s["with_zone_index"]
    assert before["indexes"] == ["rides_pkey"]
    assert after["indexes"] == ["rides_pkey", "rides_zone_idx"]
    assert "Seq Scan" in before["nodes"] and before["index_used"] == []
    assert after["index_used"] == ["rides_zone_idx"] and "Seq Scan" not in after["nodes"]
    expected = sorted(f"g{n}" for n in range(1, 20001) if n % 200 == 0)  # zone z1 of 200
    assert len(expected) == 100
    assert before["ids"] == expected and after["ids"] == expected


def test_cards_ran_exactly_as_the_file_holds_them(cap: Any) -> None:
    held = pg.steps(CARDS)
    assert len(held) == 18
    assert sorted(cap["cards"]) == sorted(held)
    for name, text in held.items():
        assert cap["cards"][name]["sql"] == text, name


def test_card_results(cap: Any) -> None:
    c = cap["cards"]
    assert c["request"]["results"][-1] == [["r1", 10], ["r2", 20], ["r3", 30]]
    assert c["count_per_zone"]["results"][-1] == [["z1", 3]]
    refused(c["email_refused"], "42501", DENIED)
    refused(c["report_guard"], "42501", WOULD_FILTER)
    assert c["publish"]["results"][-1] == [["z4"]]  # the recorded run is the second publish
    assert c["end_sessions"]["results"] == [[[True], [True]]]  # her two sessions
    assert c["sessions_left"]["results"] == [[[0]]]
    for name in ("rollout", "column_grant", "view_invoker", "support_repair"):
        assert "sqlstate" not in c[name], name


def test_catalog_cards(cap: Any) -> None:
    c = cap["cards"]
    assert c["rls_on"]["results"][0] == [
        ["ride_load", False],
        ["rides", True],
        ["staff_zone", False],
        ["zone_day_total", True],
        ["zone_list", False],
    ]
    assert [[r[0], r[1], r[2]] for r in c["policies"]["results"][0]] == [
        ["rides", "analyst", "PERMISSIVE"],
        ["rides", "loader_all", "PERMISSIVE"],
        ["rides", "ticket", "PERMISSIVE"],
        ["rides", "zone_request", "PERMISSIVE"],
        ["zone_day_total", "zone_request", "PERMISSIVE"],
    ]
    # name, superuser, BYPASSRLS: second_admin is a superuser without the attribute
    assert c["bypassers"]["results"][0] == [
        ["bypass_group", False, True],
        ["report", False, True],
        ["sdde", True, True],
        ["second_admin", True, False],
    ]
    # members of the owner role act as the owner: they bypass too
    assert c["owner_members"]["results"][0] == [
        ["rides", "deployer"],
        ["rides", "rides_owner"],
        ["zone_day_total", "deployer"],
        ["zone_day_total", "rides_owner"],
    ]


def test_printed_transactions_name_their_isolation_level(cap: Any) -> None:
    lines = "\n".join(pg.steps(CARDS).values()).splitlines()
    opened = [line for line in lines if line.startswith("BEGIN")]
    assert len(opened) == 8
    assert set(opened) == {"BEGIN ISOLATION LEVEL READ COMMITTED;"}
