"""D6 run records, silent runs, lineage and alerts on a real in-process DuckDB.

Every expected value is worked by hand from the cases in content/claims/d6.md, not read from a run.
"""

import re
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "pipeline-observability-lineage"
DATA = ROOT / "data" / "pipeline-observability-lineage"
DOWNSTREAM = ["revenue_daily", "revenue_dashboard", "station_usage"]

import capture_observability  # noqa: E402


@pytest.fixture(scope="module")
def out() -> dict[str, Any]:
    return capture_observability.capture()


@pytest.fixture(scope="module")
def incident(out: dict[str, Any]) -> dict[str, Any]:
    return out["incident.json"]


@pytest.fixture(scope="module")
def edge(out: dict[str, Any]) -> dict[str, Any]:
    return out["edge-cases.json"]["cases"]


def statements(text: str) -> str:
    """SQL without comment lines, the closing semicolon and layout."""
    body = " ".join(x for x in text.splitlines() if not x.lstrip().startswith("--"))
    return " ".join(body.split()).rstrip(";")


def alert(opened: str, notified: str | None, closed: str | None) -> dict[str, Any]:
    return {
        "job": "build_rides_clean",
        "data_day": "2026-11-28",
        "kind": "failed",
        "opened_at": f"2026-11-29T{opened}:00",
        "notified_at": notified and f"2026-11-29T{notified}:00",
        "closed_at": closed and f"2026-11-29T{closed}:00",
    }


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "d6.md").read_text("utf-8")
    block = re.search(r"```sql\n(.*?)```", sheet, re.S)
    assert block
    printed = [p for p in re.split(r"^-- .*$", block[1], flags=re.M) if p.strip()]
    names = ("finish", "silent", "downstream", "open_alert", "close_alert")
    assert len(printed) == len(names)
    for name, text in zip(names, printed, strict=True):
        assert statements((SQL / f"{name}.sql").read_text("utf-8")) == statements(text), name


def test_incident_opens_one_alert_and_closes_it(incident: dict[str, Any]) -> None:
    assert incident["engine"] == "DuckDB v2.0.1"
    steps = {s["step"]: s for s in incident["steps"]}
    assert list(steps) == [
        "started",
        "failed",
        "first_pass",
        "downstream",
        "second_pass",
        "retried",
        "closed",
    ]
    first = steps["started"]["run"]
    assert (first["status"], first["rows_out"], first["finished_at"]) == ("running", None, None)
    assert steps["failed"]["run"]["status"] == "failed"
    assert steps["failed"]["run"]["rows_out"] is None
    assert steps["first_pass"]["alerts"] == [alert("02:11", "02:11", None)]
    assert steps["first_pass"]["sent"] == 1
    assert steps["downstream"]["datasets"] == DOWNSTREAM
    assert steps["downstream"]["silent"] == []
    assert steps["second_pass"]["alerts"] == [alert("02:11", "02:11", None)]
    assert steps["second_pass"]["sent"] == 0
    assert steps["retried"]["run"]["attempt"] == 2
    assert steps["closed"]["alerts"] == [alert("02:11", "02:11", "07:21")]


def test_a_crash_leaves_a_running_row_that_is_listed(edge: dict[str, Any]) -> None:
    # heartbeats 25, 10 and 5 minutes old: only more than 10 minutes is silent
    assert edge["crash"]["silent"] == [
        {"job": "build_rides_clean", "data_day": "2026-11-28", "attempt": 1, "silent_minutes": 25}
    ]
    assert edge["crash"]["running_rows"] == 3


def test_two_alerter_passes_leave_one_unchanged_row(edge: dict[str, Any]) -> None:
    case = edge["two_alerter_passes"]
    assert case["after_first"] == [alert("02:11", "02:11", None)]
    assert case["after_second"] == case["after_first"]


def test_retry_then_success_opens_nothing_new(edge: dict[str, Any]) -> None:
    case = edge["retry_then_success"]
    closed = [alert("02:11", "02:11", "02:31")]
    assert case["after_close"] == closed
    assert case["after_second_open"] == closed
    assert case["succeeded_before_first_open"] == []


def test_a_later_failure_reopens_the_same_key(edge: dict[str, Any]) -> None:
    assert edge["reopen"]["alerts"] == [alert("03:11", None, None)]


def test_an_old_attempt_reporting_late_leaves_the_alert_open(edge: dict[str, Any]) -> None:
    case = edge["old_attempt_reports_late"]
    assert case["old_rows_changed"] == 1
    assert case["alerts"] == [alert("02:41", "02:41", None)]


def test_a_run_is_finished_once(edge: dict[str, Any]) -> None:
    case = edge["finish_twice"]
    assert (case["first_changed"], case["second_changed"]) == (1, 0)
    assert (case["run"]["status"], case["run"]["rows_out"]) == ("success", 1000)


def test_a_cycle_ends_and_lists_each_dataset_once(edge: dict[str, Any]) -> None:
    assert edge["cycle"]["datasets"] == ["revenue_daily", "revenue_dashboard", "rides_clean",
                                         "station_usage"]  # fmt: skip


def test_an_unknown_dataset_lists_nothing(edge: dict[str, Any]) -> None:
    assert edge["unknown_dataset"] == {"dataset": "weather", "datasets": []}


def test_rerun_writes_the_same_committed_bytes(out: dict[str, Any]) -> None:
    assert sorted(out) == ["edge-cases.json", "incident.json"]
    again = capture_observability.capture()
    for name, value in out.items():
        assert capture_observability.dump(again[name]) == capture_observability.dump(value)
        assert (DATA / name).read_bytes() == capture_observability.dump(value).encode()
