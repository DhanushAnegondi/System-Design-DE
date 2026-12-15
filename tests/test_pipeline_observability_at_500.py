"""G14 observability at 500 pipelines: the SQL the sheet prints, run on a real in-process DuckDB.

Every expected value is worked by hand from the seed in the test (or from the night seed in
sdde.observability_500: 13 pipelines, hourly periods due 20 minutes after they end).
"""

import re
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "pipeline-observability-at-500"
DATA = ROOT / "data" / "pipeline-observability-at-500"
SHEET = ROOT / "content" / "claims" / "g14.md"

import capture_pipeline_observability_at_500 as capture  # noqa: E402

from sdde import observability_500 as o  # noqa: E402

H, D = timedelta(hours=1), timedelta(days=1)
M20, H6 = timedelta(minutes=20), timedelta(hours=6)


def at(day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 11, day, hour, minute)


NIGHT = at(29, 5, 30)


@pytest.fixture
def con() -> duckdb.DuckDBPyConnection:
    return o.connect()


@pytest.fixture
def night() -> duckdb.DuckDBPyConnection:
    c = o.connect()
    o.seed_night(c)
    return c


def count(c: duckdb.DuckDBPyConnection, sql: str) -> int:
    row = c.execute(sql).fetchone()
    assert row is not None
    return row[0]


def ids(rows: list[tuple[Any, ...]]) -> list[str]:
    return [r[0] for r in rows]


def squash(text: str) -> str:
    return " ".join(text.split()).rstrip(";")


# ---- the files are what the sheet prints ----

PRINTED = (
    "schema", "partial_index_pg", "deliver", "generate", "page_tier",
    "roots", "slo", "unwatched", "cycles", "deadlines",
)  # fmt: skip


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = SHEET.read_text("utf-8")
    blocks = re.findall(r"```sql\n(.*?)```", sheet, re.S)
    assert len(blocks) == len(PRINTED)
    for name, block in zip(PRINTED, blocks, strict=True):
        assert squash((SQL / f"{name}.sql").read_text("utf-8")) == squash(block), name
        assert "--" not in block, name  # no SQL comments on a page
    assert "DuckDB" in sheet


def test_duckdb_has_no_partial_index_so_the_production_form_is_not_run(
    con: duckdb.DuckDBPyConnection,
) -> None:
    pg = (SQL / "partial_index_pg.sql").read_text("utf-8")
    assert "WHERE delivered_at IS NULL" in pg
    with pytest.raises(duckdb.NotImplementedException, match="partial indexes is not supported"):
        con.execute(pg)
    con.execute(
        "CREATE INDEX plain ON expectations (due_at)"
    )  # the same index without WHERE builds


# ---- the night: 78 notices, one root ----


def test_night_has_78_late_periods_and_one_root(night: duckdb.DuckDBPyConnection) -> None:
    assert count(night, "SELECT count(*) FROM expectations") == 158  # 13 x 12 hours + 2 days
    late = o.run(night, "late", as_of=NIGHT)
    assert len(late) == 78  # 13 pipelines x 6 hours (23:00 to 04:00 start)
    assert {r[0] for r in late} == {p[0] for p in o.NIGHT_PIPELINES} - {"finance_revenue"}
    assert o.run(night, "roots", as_of=NIGHT) == [("rides_raw", "ingest", 1, at(28, 23), 6)]


def test_page_tiers_follow_the_downstream_chain(night: duckdb.DuckDBPyConnection) -> None:
    tiers = dict(night.execute("SELECT pipeline_id, page_tier FROM pipelines").fetchall())
    assert tiers["rides_raw"] == 1  # tier 3, but fares_hourly (2) feeds finance_revenue (1)
    assert tiers["fares_hourly"] == 1 and tiers["finance_revenue"] == 1
    assert tiers["trips_clean"] == 2 and tiers["zone_demand"] == 3  # nothing downstream


def test_late_periods_pile_up_but_the_root_stays_one(night: duckdb.DuckDBPyConnection) -> None:
    for hour, late in ((0, 13), (1, 26), (2, 39), (3, 52), (4, 65), (5, 78)):
        assert len(o.run(night, "late", as_of=at(29, hour, 30))) == late
        assert ids(o.run(night, "roots", as_of=at(29, hour, 30))) == ["rides_raw"]


def test_finance_is_late_at_0630_but_explained(night: duckdb.DuckDBPyConnection) -> None:
    assert "finance_revenue" not in ids(o.run(night, "late", as_of=NIGHT))  # due 06:00
    late = o.run(night, "late", as_of=at(29, 6, 30))
    assert len(late) == 92  # 13 x 7 + the daily table
    assert ids(o.run(night, "roots", as_of=at(29, 6, 30))) == ["rides_raw"]


def test_one_alert_that_pages_the_root_team(night: duckdb.DuckDBPyConnection) -> None:
    first = o.evaluate(night, NIGHT)
    assert first["opened"] == ["rides_raw"] and first["closed"] == []
    assert first["notify"] == [("rides_raw", "ingest", 1, "page")]
    assert count(night, "SELECT count(*) FROM alerts WHERE closed_at IS NULL") == 1
    again = o.evaluate(night, at(29, 5, 31))
    assert again == {"opened": [], "closed": [], "notify": []}  # no second alert, no second page


# ---- recovery: dependents do not all become roots at once ----


def recover(c: duckdb.DuckDBPyConnection) -> None:
    for start in range(23, 29):  # hours 23:00 to 04:00 start
        day, hour = (28, start) if start == 23 else (29, start - 24)
        o.deliver(c, "rides_raw", at(day, hour), at(29, 5, 40))


def test_dependents_wait_30_minutes_after_the_root_delivers(
    night: duckdb.DuckDBPyConnection,
) -> None:
    recover(night)
    assert o.run(night, "roots", as_of=at(29, 5, 41)) == []
    assert o.run(night, "roots", as_of=at(29, 6, 9)) == []  # T + 29 min
    roots = o.run(night, "roots", as_of=at(29, 6, 11))  # T + 31 min
    assert len(roots) == 12 and "finance_revenue" not in ids(roots)
    assert "fares_hourly" in ids(roots) and roots[0][0] == "fares_hourly"  # page tier 1 first
    assert all(r[4] == 6 for r in roots)


def test_without_the_hold_all_twelve_would_open_at_once(night: duckdb.DuckDBPyConnection) -> None:
    recover(night)
    sql = (SQL / "roots.sql").read_text("utf-8")
    plain = o.without_hold(sql)
    assert plain != sql
    roots = night.execute(plain, {"as_of": at(29, 5, 41)}).fetchall()
    assert len(roots) == 12 and roots[0][:3] == ("fares_hourly", "finance", 1)


def test_root_alert_closes_as_recovered_and_the_dependents_open_later(
    night: duckdb.DuckDBPyConnection,
) -> None:
    o.evaluate(night, NIGHT)
    recover(night)
    assert o.evaluate(night, at(29, 5, 41))["closed"] == [("rides_raw", "recovered")]
    assert o.evaluate(night, at(29, 6, 9)) == {"opened": [], "closed": [], "notify": []}
    later = o.evaluate(night, at(29, 6, 11))
    assert len(later["opened"]) == 12
    assert later["notify"][0] == ("fares_hourly", "finance", 1, "page")
    assert sum(n[3] == "ticket" for n in later["notify"]) == 11  # the tier 2 and 3 ones


# ---- chains and spans ----

CHAIN = [("A", "ta", 3, H, M20, True), ("B", "tb", 2, H, M20, True), ("C", "tc", 1, H, M20, True)]


def chain(c: duckdb.DuckDBPyConnection, delivered: dict[str, datetime | None]) -> None:
    o.add_registry(c, CHAIN, [("A", "B"), ("B", "C")])
    for pid, when in delivered.items():
        o.expect(c, pid, at(29, 14), when)
    o.set_page_tiers(c)


def test_chain_all_late_has_one_root(con: duckdb.DuckDBPyConnection) -> None:
    chain(con, {"A": None, "B": None, "C": None})
    assert o.run(con, "roots", as_of=at(29, 15, 30)) == [("A", "ta", 1, at(29, 14), 1)]


def test_a_delivered_middle_leaves_two_roots(con: duckdb.DuckDBPyConnection) -> None:
    chain(con, {"A": None, "B": at(29, 15, 10), "C": None})
    assert o.run(con, "roots", as_of=at(29, 15, 30)) == [
        ("A", "ta", 1, at(29, 14), 1),
        ("C", "tc", 1, at(29, 14), 1),
    ]


DAILY = [("H", "th", 2, H, M20, True), ("D", "td", 1, D, H6, True)]


def daily(c: duckdb.DuckDBPyConnection, late_hour: datetime) -> list[tuple[Any, ...]]:
    o.add_registry(c, DAILY, [("H", "D")])
    o.expect(c, "H", late_hour, None)
    o.expect(c, "D", at(28, 0), None)  # due 29th 06:00
    o.set_page_tiers(c)
    return o.run(c, "roots", as_of=at(29, 7))


def test_a_late_hour_inside_the_day_explains_the_daily(con: duckdb.DuckDBPyConnection) -> None:
    assert daily(con, at(28, 10)) == [("H", "th", 1, at(28, 10), 1)]


def test_a_late_hour_outside_the_day_does_not(con: duckdb.DuckDBPyConnection) -> None:
    got = daily(con, at(29, 0))  # 00:00 on the 29th starts when the 28th ends
    assert got == [("D", "td", 1, at(28, 0), 1), ("H", "th", 1, at(29, 0), 1)]


# ---- alerts: merge, tier change, inactive ----


def test_an_upstream_that_becomes_late_closes_the_dependent_as_merged(
    con: duckdb.DuckDBPyConnection,
) -> None:
    o.add_registry(con, CHAIN[:2], [("A", "B")])
    o.expect(con, "A", at(29, 14), at(29, 14, 50))
    o.expect(con, "B", at(29, 14), None)
    o.set_page_tiers(con)
    assert o.evaluate(con, at(29, 15, 30))["opened"] == ["B"]
    con.execute("UPDATE expectations SET delivered_at = NULL WHERE pipeline_id = 'A'")  # withdrawn
    both = o.evaluate(con, at(29, 15, 40))
    assert both["opened"] == ["A"] and both["closed"] == [("B", "merged")]
    o.deliver(con, "A", at(29, 14), at(29, 15, 50))
    assert o.evaluate(con, at(29, 15, 55))["closed"] == [("A", "recovered")]


def test_a_better_page_tier_pages_again(con: duckdb.DuckDBPyConnection) -> None:
    o.add_registry(con, [("X", "tx", 3, H, M20, True)], [])
    o.expect(con, "X", at(29, 14), None)
    o.set_page_tiers(con)
    assert o.evaluate(con, at(29, 15, 30))["notify"] == [("X", "tx", 3, "ticket")]
    assert o.evaluate(con, at(29, 15, 35))["notify"] == []
    con.execute(
        "INSERT INTO pipelines VALUES ('Z', 'tz', 1, INTERVAL 1 DAY, INTERVAL 6 HOUR, true, 1)"
    )
    con.execute("INSERT INTO dependencies VALUES ('X', 'Z')")
    o.set_page_tiers(con)
    assert o.evaluate(con, at(29, 15, 40))["notify"] == [("X", "tx", 1, "page")]
    assert count(con, "SELECT count(*) FROM alerts") == 1  # still one row for X


def test_inactive_pipelines_are_not_listed_and_do_not_lift_tiers(
    con: duckdb.DuckDBPyConnection,
) -> None:
    pipes = [
        ("A", "ta", 3, H, M20, True),
        ("M", "tm", 2, H, M20, True),
        ("C", "tc", 1, H, M20, True),
    ]
    o.add_registry(con, pipes, [("A", "M"), ("M", "C")])
    o.expect(con, "A", at(29, 14), None)
    o.expect(con, "M", at(29, 14), None)
    o.set_page_tiers(con)
    assert dict(con.execute("SELECT pipeline_id, page_tier FROM pipelines").fetchall())["A"] == 1
    assert o.evaluate(con, at(29, 15, 30))["opened"] == ["A"]
    con.execute("UPDATE pipelines SET active = false WHERE pipeline_id = 'M'")
    o.set_page_tiers(con)
    assert dict(con.execute("SELECT pipeline_id, page_tier FROM pipelines").fetchall())["A"] == 3
    assert [r[0] for r in o.run(con, "roots", as_of=at(29, 15, 30))] == ["A"]
    con.execute("UPDATE pipelines SET active = false WHERE pipeline_id = 'A'")
    assert o.run(con, "roots", as_of=at(29, 15, 30)) == []
    assert o.evaluate(con, at(29, 15, 31))["closed"] == [("A", "retired")]


# ---- delivery marks ----


def test_the_second_success_changes_nothing(con: duckdb.DuckDBPyConnection) -> None:
    o.add_registry(con, [("Q", "tq", 1, D, H6, True)], [])
    o.expect(con, "Q", at(28, 0), None)  # due 29th 06:00
    assert o.deliver(con, "Q", at(28, 0), at(29, 5, 50)) == 1
    assert o.deliver(con, "Q", at(28, 0), at(29, 6, 10)) == 0
    assert (
        count(
            con,
            "SELECT count(*) FROM expectations WHERE delivered_at = TIMESTAMP '2026-11-29 05:50'",
        )
        == 1
    )


def test_a_mark_for_a_period_with_no_row_is_lost_until_the_repair_marks_it_again(
    con: duckdb.DuckDBPyConnection,
) -> None:
    # Hourly X, 03:00 to 04:00 on the 28th, due 04:20.
    # A run finishes at 04:10 while the generator is stopped.
    o.add_registry(con, [("X", "tx", 2, H, M20, True)], [])
    assert o.deliver(con, "X", at(28, 3), at(28, 4, 10)) == 0  # no row yet: nothing is marked
    o.generate(
        con, at(28, 0), at(28, 12)
    )  # the restart creates the past periods with delivered_at empty
    assert ("X", at(28, 3)) in o.run(con, "late", as_of=at(28, 12))  # delivered, yet listed late
    assert (
        o.deliver(con, "X", at(28, 3), at(28, 4, 10)) == 1
    )  # the repair: mark it from the finished run
    assert ("X", at(28, 3)) not in o.run(con, "late", as_of=at(28, 12))


def test_a_withdrawn_period_is_late_until_the_corrected_run(con: duckdb.DuckDBPyConnection) -> None:
    o.add_registry(con, [("Q", "tq", 1, D, H6, True)], [])
    o.expect(con, "Q", at(28, 0), None)
    o.deliver(con, "Q", at(28, 0), at(29, 5, 50))
    o.deliver(con, "Q", at(28, 0), at(29, 6, 10))
    assert o.run(con, "slo", as_of=at(29, 6, 15)) == [("Q", 1, 1, 1)]
    con.execute("UPDATE expectations SET delivered_at = NULL WHERE pipeline_id = 'Q'")
    assert o.run(con, "slo", as_of=at(29, 6, 15)) == [("Q", 1, 1, 0)]
    assert [r[0] for r in o.run(con, "late", as_of=at(29, 6, 15))] == ["Q"]
    assert o.deliver(con, "Q", at(28, 0), at(29, 9)) == 1
    assert o.run(con, "slo", as_of=at(29, 9, 30)) == [("Q", 1, 1, 0)]  # 3 hours past due


def test_the_objective_counts_due_periods_in_the_window(con: duckdb.DuckDBPyConnection) -> None:
    pipes = [
        ("S", "ts", 2, H, M20, True),
        ("T", "tt", 1, D, H6, True),
        ("U", "tu", 3, H, M20, False),
    ]
    o.add_registry(con, pipes, [])
    now = at(29, 12)
    o.expect(con, "S", at(29, 8), at(29, 9, 10))  # due 09:20, on time
    o.expect(con, "S", at(29, 9), at(29, 10, 30))  # due 10:20, late
    o.expect(con, "S", at(29, 10), None)  # due 11:20, undelivered
    o.expect(con, "S", at(29, 11), None)  # due 12:20: not yet due, left out
    o.expect(con, "S", datetime(2026, 10, 30, 10), at(30, 0))  # due 30 Oct 11:20: before the window
    o.expect(
        con, "S", datetime(2026, 10, 30, 12), datetime(2026, 10, 30, 13, 10)
    )  # due 13:20, inside
    o.expect(con, "T", at(27, 0), at(28, 5, 0))  # due 28th 06:00, on time
    o.expect(con, "U", at(29, 8), None)  # inactive
    assert o.run(con, "slo", as_of=now) == [("S", 2, 4, 2), ("T", 1, 1, 1)]


def test_objective_arithmetic_of_the_sheet() -> None:
    assert 400 * 24 + 100 == 9_700 and 9_700 * 365 == 3_540_500
    assert round(3_540_500 * 1.1) == 3_894_550
    assert 13 * 6 == 78 and 9_700 / 200 == 48.5 and round(48.5 * 60 / 500, 2) == 5.82
    assert -(-720 * 99 // 100) == 713 and 720 - 713 == 7  # ceil(712.8)
    assert -(-30 * 99 // 100) == 30 and round(29 / 30 * 100, 1) == 96.7


# ---- generator, unwatched, cycles, deadlines ----

GEN = [("X", "tx", 2, H, M20, True), ("Y", "ty", 1, D, H6, True), ("Z", "tz", 3, H, M20, False)]


def test_the_generator_writes_48_hours_ahead_and_a_rerun_adds_nothing(
    con: duckdb.DuckDBPyConnection,
) -> None:
    o.add_registry(con, GEN, [])
    o.generate(con, NIGHT, NIGHT)
    assert count(con, "SELECT count(*) FROM expectations WHERE pipeline_id = 'X'") == 54
    assert count(con, "SELECT count(*) FROM expectations WHERE pipeline_id = 'Y'") == 3
    assert count(con, "SELECT count(*) FROM expectations WHERE pipeline_id = 'Z'") == 0
    first = con.execute(
        "SELECT * FROM expectations WHERE pipeline_id = 'X' ORDER BY period_start"
    ).fetchone()
    assert first == ("X", at(29, 0), at(29, 1), at(29, 1, 20), None, None, None, None)
    daily_row = con.execute(
        "SELECT * FROM expectations WHERE pipeline_id = 'Y' ORDER BY period_start"
    ).fetchone()
    assert daily_row == ("Y", at(29, 0), at(30, 0), at(30, 6), None, None, None, None)
    last_due = con.execute(
        "SELECT max(due_at) FROM expectations WHERE pipeline_id = 'X'"
    ).fetchone()
    assert last_due == (datetime(2026, 12, 1, 6, 20),)
    o.deliver(con, "X", at(29, 0), at(29, 0, 10))
    o.deliver(con, "X", at(29, 1), at(29, 1, 10))
    con.execute(
        "UPDATE expectations SET delivered_at = NULL WHERE pipeline_id = 'X' AND period_start = ?",
        [at(29, 1)],
    )
    snapshot = con.execute("SELECT * FROM expectations ORDER BY ALL").fetchall()
    assert o.generate(con, NIGHT, NIGHT) == 0
    assert con.execute("SELECT * FROM expectations ORDER BY ALL").fetchall() == snapshot
    assert o.generate(con, at(29, 6, 30), at(29, 6, 30)) == 1  # only X's Dec 1 06:00 hour is new


UNW = [("U1", "t", 2, H, M20, True), ("U2", "t", 2, H, M20, True), ("U3", "t", 2, D, H6, True)]


def test_the_horizon_query_lists_a_stopped_generator_before_lateness_goes_blind(
    con: duckdb.DuckDBPyConnection,
) -> None:
    o.add_registry(con, UNW + [("U4", "t", 2, H, M20, False)], [])
    stop = at(27, 12)
    for pid in ("U1", "U2", "U3", "U4"):  # hand-set: the last row is due 48 hours after the stop
        con.execute(
            "INSERT INTO expectations (pipeline_id, period_start, period_end, due_at) "
            "VALUES (?, ?, ?, ?)",
            [pid, at(29, 10), at(29, 11), at(29, 12)],
        )
    assert o.run(con, "unwatched", as_of=stop + timedelta(hours=30)) == []
    assert o.run(con, "unwatched", as_of=stop + timedelta(hours=35)) == []
    assert o.run(con, "unwatched", as_of=stop + timedelta(hours=36)) == [("U1",), ("U2",), ("U3",)]
    assert o.run(con, "unwatched", as_of=stop + timedelta(hours=40)) == [("U1",), ("U2",), ("U3",)]


def test_the_horizon_query_on_generator_rows(con: duckdb.DuckDBPyConnection) -> None:
    o.add_registry(con, UNW, [])
    stop = at(27, 12)
    o.generate(con, at(27, 0), stop)
    assert o.run(con, "unwatched", as_of=stop + timedelta(hours=30)) == []
    assert o.run(con, "unwatched", as_of=stop + timedelta(hours=40)) == [("U1",), ("U2",)]
    # the daily one has a row due 30th 06:00: listed once 12 hours remain, from the 29th 18:00
    assert ids(o.run(con, "unwatched", as_of=at(29, 18))) == ["U1", "U2", "U3"]


def test_cycles_are_listed_once_and_nothing_loops(con: duckdb.DuckDBPyConnection) -> None:
    pipes = [(n, "t", t, H, M20, True) for n, t in (("A", 3), ("B", 2), ("C", 1), ("D", 3))]
    o.add_registry(con, pipes, [("A", "B"), ("B", "C"), ("C", "A"), ("D", "A")])
    assert o.run(con, "cycles") == [("A",), ("B",), ("C",)]
    o.set_page_tiers(con)  # ends although the registry has a cycle
    assert dict(con.execute("SELECT pipeline_id, page_tier FROM pipelines").fetchall()) == {
        "A": 1, "B": 1, "C": 1, "D": 1,
    }  # fmt: skip
    for pid in "ABC":
        o.expect(con, pid, at(29, 14), None)
    assert (
        o.run(con, "roots", as_of=at(29, 15, 30)) == []
    )  # a late cycle has no root: nobody alerted


def test_an_acyclic_registry_has_no_cycle(con: duckdb.DuckDBPyConnection) -> None:
    o.add_registry(con, CHAIN, [("A", "B"), ("B", "C")])
    assert o.run(con, "cycles") == []


@pytest.mark.parametrize(
    ("daily_due_after", "violations"),
    [(H6, []), (timedelta(minutes=20), []), (timedelta(minutes=10), [("H", "D")])],
)
def test_the_deadline_rule(
    con: duckdb.DuckDBPyConnection,
    daily_due_after: timedelta,
    violations: list[tuple[str, str]],
) -> None:
    o.add_registry(
        con, [("H", "t", 2, H, M20, True), ("D", "t", 1, D, daily_due_after, True)], [("H", "D")]
    )
    o.generate(con, at(28, 0), at(28, 0))
    assert o.run(con, "deadlines") == violations  # equal due times are allowed


# ---- waivers and a changed schedule ----


def waive(c: duckdb.DuckDBPyConnection, pid: str, start: datetime) -> None:
    c.execute(
        "UPDATE expectations SET waived_at = ?, waived_by = 'on-call', "
        "waive_reason = 'source gone' WHERE pipeline_id = ? AND period_start = ?",
        [at(29, 16), pid, start],
    )


def test_a_waived_period_closes_the_alert_and_still_counts_as_not_on_time(
    con: duckdb.DuckDBPyConnection,
) -> None:
    o.add_registry(con, CHAIN[:2], [("A", "B")])
    o.expect(con, "A", at(29, 14), None)
    o.expect(con, "B", at(29, 14), None)
    o.set_page_tiers(con)
    assert o.evaluate(con, at(29, 15, 30))["opened"] == ["A"]
    waive(con, "A", at(29, 14))
    # A is not late any more, and its waived period explains nothing: B is now the root
    after = o.evaluate(con, at(29, 16, 1))
    assert after["closed"] == [("A", "recovered")] and after["opened"] == ["B"]
    assert [r[0] for r in o.run(con, "late", as_of=at(29, 16, 1))] == ["B"]
    waive(con, "B", at(29, 14))
    assert o.evaluate(con, at(29, 16, 2))["closed"] == [("B", "recovered")]
    assert o.run(con, "slo", as_of=at(29, 16, 2)) == [("A", 3, 1, 0), ("B", 2, 1, 0)]
    o.expect(con, "A", at(29, 15), None)  # the next outage pages again
    assert o.evaluate(con, at(29, 16, 30))["opened"] == ["A"]


def test_a_waiver_needs_the_person_and_the_reason(con: duckdb.DuckDBPyConnection) -> None:
    o.add_registry(con, CHAIN[:1], [])
    o.expect(con, "A", at(29, 14), None)
    with pytest.raises(duckdb.ConstraintException):
        con.execute("UPDATE expectations SET waived_at = TIMESTAMP '2026-11-29 16:00'")


def test_hourly_to_daily_at_1400_still_owes_todays_daily_period(
    con: duckdb.DuckDBPyConnection,
) -> None:
    o.add_registry(con, [("P", "tp", 1, H, M20, True)], [])
    o.generate(con, at(29, 0), at(29, 14))
    for hour in range(13):
        o.deliver(con, "P", at(29, hour), at(29, hour + 1, 10))
    # the deploy job: new period, drop the rows not yet due, run the generator
    con.execute("UPDATE pipelines SET period = INTERVAL 1 DAY, due_after = INTERVAL 6 HOUR")
    con.execute("DELETE FROM expectations WHERE delivered_at IS NULL AND due_at >= ?", [at(29, 14)])
    o.generate(con, at(29, 0), at(29, 14))
    today = con.execute(
        "SELECT period_end, delivered_at FROM expectations WHERE period_start = ? ORDER BY 1",
        [at(29, 0)],
    ).fetchall()
    assert today == [(at(29, 1), at(29, 1, 10)), (at(30, 0), None)]  # the hour and the day
    assert [r[1] for r in o.run(con, "late", as_of=at(30, 7))] == [at(29, 0)]  # the missed day
    assert o.deliver(con, "P", at(29, 0), at(30, 7)) == 1  # marks the daily row only
    assert o.run(con, "late", as_of=at(30, 7, 1)) == []


# ---- the capture ----


def test_rerun_writes_the_same_committed_bytes() -> None:
    out = capture.capture()
    assert out == capture.capture()
    for name, value in out.items():
        assert (DATA / f"{name}.json").read_bytes() == capture.dump(value).encode(), name
    assert out["night"]["engine"] == "DuckDB v2.0.1"
    assert out["night"]["rows"]["expectations"] == 158
    assert out["night"]["at_0530"]["late_periods"] == 78
    assert out["night"]["at_0530"]["roots"][0]["pipeline_id"] == "rides_raw"
    assert out["night"]["recovery"]["without_hold_roots"] == 12
