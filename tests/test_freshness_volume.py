"""D5 freshness, volume and anomaly checks on a real in-process DuckDB.

Every expected value is worked by hand from the seed in content/claims/d5.md, not read from a run.
"""

import re
import sys
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "freshness-volume-anomaly-checks"
DATA = ROOT / "data" / "freshness-volume-anomaly-checks"

import capture_freshness_volume  # noqa: E402

from sdde import freshness  # noqa: E402


@pytest.fixture(scope="module")
def out() -> dict[str, Any]:
    return capture_freshness_volume.capture()


@pytest.fixture(scope="module")
def week(out: dict[str, Any]) -> dict[str, Any]:
    return out["week.json"]


@pytest.fixture(scope="module")
def edge(out: dict[str, Any]) -> dict[str, Any]:
    return out["edge-cases.json"]["cases"]


def statements(text: str) -> str:
    """SQL without comment lines, the closing semicolon and layout."""
    body = " ".join(x for x in text.splitlines() if not x.lstrip().startswith("--"))
    return " ".join(body.split()).rstrip(";")


def answer(judged: dict[str, Any]) -> tuple[Any, ...]:
    return judged["arrival"], judged["volume"], judged["rides"]


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "d5.md").read_text("utf-8")
    block = re.search(r"```sql\n(.*?)```", sheet, re.S)
    assert block
    printed = [p for p in re.split(r"^-- .*$", block[1], flags=re.M) if p.strip()]
    assert len(printed) == 3
    for name, text in zip(("arrival", "volume", "newest_event"), printed, strict=True):
        assert statements((SQL / f"{name}.sql").read_text("utf-8")) == statements(text), name


def test_seed_is_eight_weeks_with_a_zero_median_offset() -> None:
    history = freshness.history()
    assert len(history) == 56
    assert history[0]["data_day"] == date(2026, 9, 28)  # a Monday
    assert history[-1]["data_day"] == date(2026, 11, 22)
    # week 1 Monday 1000-20, week 8 Saturday and Sunday 400-20
    assert history[0]["row_count"] == 980
    assert [r["row_count"] for r in history[-2:]] == [380, 380]
    assert history[0]["finished_at"] == datetime(2026, 9, 29, 2, 0)
    assert history[0]["newest_event_at"] == datetime(2026, 9, 28, 23, 50)


def test_the_judged_week(week: dict[str, Any]) -> None:
    assert week["engine"] == "DuckDB v2.0.1"
    assert week["as_of"] == "2026-11-29T04:00:00"
    days = week["days"]
    assert [d["data_day"] for d in days] == [f"2026-11-{n}" for n in range(23, 29)]
    assert [answer(d) for d in days] == [
        ("on_time", "ok", 1000),
        ("on_time", "short", 610),
        ("missing", None, None),
        ("late", "ok", 1000),
        ("on_time", "short", 0),
        ("on_time", "ok", 400),
    ]
    assert [d["usual"] for d in days] == [1000, 1000, 1000, 1000, 1000, 400]
    assert [d["days"] for d in days] == [8] * 6
    assert [d["minutes_behind"] for d in days] == [10, 10, None, 10, None, 10]


def test_wednesday_is_missing_not_absent() -> None:
    con = freshness.connect()
    freshness.expect(con, date(2026, 11, 25))  # expected, and no run row at all
    params = {"feed": "rides", "data_day": date(2026, 11, 25), "as_of": datetime(2026, 11, 29, 4)}
    assert freshness.query(con, "arrival", params) == [
        {"data_day": date(2026, 11, 25), "arrival": "missing"}
    ]


def test_a_run_table_alone_has_no_row_for_wednesday(week: dict[str, Any]) -> None:
    found = [r["data_day"] for r in week["naive_run_query"]["rows"]]
    assert found == ["2026-11-23", "2026-11-24", "2026-11-26", "2026-11-27", "2026-11-28"]


def test_the_two_weaker_baselines(week: dict[str, Any]) -> None:
    flagged = {r["data_day"]: r["flagged"] for r in week["fixed_floor"]["rows"]}
    assert flagged["2026-11-24"] is False  # 610 passes a floor of 500
    assert flagged["2026-11-28"] is True  # the normal Saturday of 400
    # (380 + 380 + 1000 + 610 + 1000 + 0) / 6 = 561.67; 0.8 of it 449.33
    assert week["trailing_mean"]["rows"] == [
        {"mean": 561.67, "limit_rides": 449.33, "days": 6, "rides": 400, "flagged": True}
    ]


def test_before_the_due_time_it_is_waiting(edge: dict[str, Any]) -> None:
    case = edge["before_due"]
    assert case["as_of"] == "2026-11-29T02:30:00"
    assert answer(case["judged"]) == ("waiting", None, None)
    assert case["judged"]["minutes_behind"] is None


def test_no_expectation_is_an_error_never_a_pass(edge: dict[str, Any]) -> None:
    assert edge["no_expectation"] == {
        "data_day": "2026-11-29",
        "arrival_rows": 0,
        "error": "NotExpected",
    }


def test_a_running_row_does_not_count(edge: dict[str, Any]) -> None:
    assert answer(edge["running_only"]["judged"]) == ("missing", None, None)


def test_three_earlier_weekdays_give_no_baseline(edge: dict[str, Any]) -> None:
    judged = edge["new_feed"]["judged"]
    assert (judged["volume"], judged["days"], judged["rides"]) == ("no_baseline", 3, 400)


def test_a_replayed_file_has_a_normal_count_and_old_events(edge: dict[str, Any]) -> None:
    case = edge["stale_file"]
    assert answer(case["judged"]) == ("on_time", "ok", 400)
    assert case["judged"]["minutes_behind"] == 1450  # 10 + 1440
    assert case["judged"]["newest"] == "stale"
    assert case["normal_day"]["minutes_behind"] == 10
    assert case["normal_day"]["newest"] == "ok"


def test_a_zero_row_retry_does_not_borrow_the_older_newest_event(edge: dict[str, Any]) -> None:
    case = edge["zero_row_retry"]
    assert answer(case["judged"]) == ("on_time", "short", 0)
    assert case["judged"]["minutes_behind"] is None  # arg_max_null
    assert case["plain_arg_max_minutes"] == 10  # arg_max falls back to attempt 1


def test_a_correction_reopens_volume_only(edge: dict[str, Any]) -> None:
    case = edge["correction"]
    assert answer(case["before"]) == ("on_time", "short", 610)
    assert answer(case["after"]) == ("on_time", "ok", 1000)


def test_an_older_attempt_finishing_last_changes_nothing(edge: dict[str, Any]) -> None:
    case = edge["older_finishes_last"]
    assert answer(case["only_attempt_2"]) == ("late", "ok", 1000)  # 05:00, due 03:00
    assert case["both"] == case["only_attempt_2"]


def test_missing_becomes_late_and_the_old_time_still_says_missing(edge: dict[str, Any]) -> None:
    case = edge["missing_then_late"]
    assert answer(case["at_07_00"]) == ("late", "ok", 1000)
    assert answer(case["at_04_00"]) == ("missing", None, None)


def test_success_without_a_count_is_refused(edge: dict[str, Any]) -> None:
    assert edge["success_without_count"] == {"error": "ConstraintException", "rows_added": 0}


def test_a_drop_that_lasts_is_learned(edge: dict[str, Any]) -> None:
    rows = edge["lasting_drop"]["tuesdays"]
    assert [(r["data_day"], r["usual"], r["limit"], r["volume"]) for r in rows] == [
        ("2026-11-24", 1000, 800, "short"),
        ("2026-12-01", 1000, 800, "short"),
        ("2026-12-08", 995, 796, "short"),
        ("2026-12-15", 985, 788, "short"),
        ("2026-12-22", 840, 672, "ok"),
    ]
    assert [r["rides"] for r in rows] == [700] * 5
    assert rows[0]["as_of"] == "2026-11-26T04:00:00"


def test_a_double_load_is_high(edge: dict[str, Any]) -> None:
    judged = edge["double_load"]["judged"]
    assert (judged["volume"], judged["rides"]) == ("high", 2000)


@pytest.mark.parametrize(
    ("rides", "volume"),
    [(799, "short"), (800, "ok"), (1200, "ok"), (1201, "high")],
)
def test_the_volume_limits(rides: int, volume: str) -> None:
    con = freshness.connect()
    freshness.seed(con, freshness.history())
    freshness.seed(con, [freshness.run(date(2026, 11, 23), rides)])
    judged = freshness.judge(con, date(2026, 11, 23), datetime(2026, 11, 25, 4, 0))
    assert judged["volume"] == volume


@pytest.mark.parametrize(
    ("minutes", "verdict"),
    [(10, "ok"), (180, "ok"), (181, "stale"), (-1, "fail"), (None, "not_judged")],
)
def test_newest_event_rule(minutes: int | None, verdict: str) -> None:
    assert freshness.newest_verdict(minutes) == verdict


def test_rerun_writes_the_same_committed_bytes(out: dict[str, Any]) -> None:
    assert sorted(out) == ["edge-cases.json", "week.json"]
    again = capture_freshness_volume.capture()
    for name, value in out.items():
        assert capture_freshness_volume.dump(again[name]) == capture_freshness_volume.dump(value)
        assert (DATA / name).read_bytes() == capture_freshness_volume.dump(value).encode()
