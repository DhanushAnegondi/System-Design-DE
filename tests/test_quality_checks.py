"""D1 quality-dimension checks on a real in-process DuckDB.

Every expected value is worked by hand from the seed in content/claims/d1.md, not read from a run.
"""

import json
import re
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "quality-dimension-checks"
DATA = ROOT / "data" / "quality-dimension-checks"
CHECKS = ["completeness", "uniqueness", "validity", "consistency", "freshness"]

import capture_quality_checks  # noqa: E402

from sdde import quality  # noqa: E402


@pytest.fixture(scope="module")
def out() -> dict[str, Any]:
    return capture_quality_checks.capture()


@pytest.fixture(scope="module")
def planted(out: dict[str, Any]) -> dict[str, Any]:
    return out["checks.json"]


@pytest.fixture(scope="module")
def edge(out: dict[str, Any]) -> dict[str, Any]:
    return out["edge-cases.json"]["cases"]


def verdicts(results: list[dict[str, Any]]) -> list[str]:
    assert [r["check"] for r in results] == CHECKS
    return [r["verdict"] for r in results]


def statements(text: str) -> str:
    """SQL without comment lines, the closing semicolon and layout."""
    body = " ".join(x for x in text.splitlines() if not x.lstrip().startswith("--"))
    return " ".join(body.split()).rstrip(";")


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "d1.md").read_text("utf-8")
    block = re.search(r"```sql\n(.*?)```", sheet, re.S)
    assert block
    printed = re.split(r"^-- (\w+):.*$", block[1], flags=re.M)[1:]
    assert printed[0::2] == CHECKS
    for name, text in zip(printed[0::2], printed[1::2], strict=True):
        assert statements((SQL / f"{name}.sql").read_text("utf-8")) == statements(text), name


def test_planted_batch_counts(planted: dict[str, Any]) -> None:
    assert planted["engine"] == "DuckDB v2.0.1"
    assert planted["batch"] == {
        "listed": 300,
        "stored": 300,  # claim 1: the total matches
        "distinct_ids": 297,
        "count_fare_cents": 296,  # claim 3: 296 of 300
    }
    q = planted["queries"]
    assert q["completeness"] == {"failing": 3}
    assert q["unlisted"] == {"failing": 0}
    assert q["uniqueness"] == {"failing": 3}
    assert q["validity"] == {"failing": 6, "naive_not": 2}  # 4 empty + 2 negative; NOT sees 2
    assert q["consistency"] == {"failing": 5, "inner_join_rows": 295}
    assert q["freshness"] == {"age_minutes": 130}  # 23:50 to 02:00
    assert verdicts(planted["results"]) == ["fail", "fail", "fail", "fail", "pass"]
    assert [r["failing"] for r in planted["results"]] == [3, 3, 6, 5, None]
    assert planted["day_state"] == "not publishable"


def test_planted_defects_are_in_the_rows(planted: dict[str, Any]) -> None:
    rows = planted["planted_rows"]
    ids = [r["ride_id"] for r in rows]
    # the three listed rides are absent from the batch that is loaded
    # (planted_rows cannot show an absence)
    assert not {"R101", "R102", "R103"} & {r["ride_id"] for r in quality.planted()}
    assert [ids.count(i) for i in ("R001", "R002", "R003")] == [2, 2, 2]
    assert [r["ride_id"] for r in rows if r["fare_cents"] is None] == [
        "R010", "R020", "R030", "R040",
    ]  # fmt: skip
    assert [r["ride_id"] for r in rows if (r["fare_cents"] or 0) < 0] == ["R050", "R060"]
    assert [r["ride_id"] for r in rows if r["station_id"] == "S99"] == [
        "R201", "R202", "R203", "R204", "R205",
    ]  # fmt: skip
    assert len(rows) == 6 + 4 + 2 + 5


def test_empty_batch_counts_nothing_and_does_not_pass(edge: dict[str, Any]) -> None:
    case = edge["empty_batch"]
    assert case["raw"] == {
        "completeness": 300,
        "uniqueness": 0,
        "validity": 0,
        "consistency": 0,
        "age_minutes": None,
    }
    # claim 8: on no rows count is 0, max and sum are NULL
    assert case["aggregates"] == {"count_star": 0, "max_ended_at": None, "sum_fare_cents": None}
    assert verdicts(case["results"]) == ["fail"] + ["not_evaluated"] * 4
    assert [r["failing"] for r in case["results"]] == [300, None, None, None, None]


def test_no_manifest_is_waiting_not_zero(edge: dict[str, Any]) -> None:
    case = edge["no_manifest"]
    assert verdicts(case["results"]) == ["waiting"] * 5
    assert [r["failing"] for r in case["results"]] == [None] * 5
    assert case["day_state"] == "provisional"


def test_manifest_of_zero_rides_needs_a_person(edge: dict[str, Any]) -> None:
    case = edge["manifest_zero"]
    assert verdicts(case["results"]) == ["pass"] + ["not_evaluated"] * 4
    assert case["results"][0]["failing"] == 0
    assert case["day_state"] == "needs confirmation"


def test_loader_never_stores_a_batch_twice(edge: dict[str, Any]) -> None:
    unchanged = {"rows_before": 300, "rows_after": 300, "load_records": 1}
    assert edge["retry_same_manifest"] == {"outcome": "already loaded"} | unchanged
    assert edge["retry_different_manifest"] == {"outcome": "refused"} | unchanged
    assert edge["second_insert_without_looking"] == {"outcome": "ConstraintException"} | unchanged
    assert edge["crash_before_commit"] == {"rows": 0, "load_records": 0}


def test_checker_rerun_gives_the_same_five_rows(edge: dict[str, Any]) -> None:
    case = edge["checker_rerun"]
    assert case["first"] == case["second"]
    assert len(case["second"]) == case["result_rows_stored"] == 5


def test_an_older_revision_never_replaces_the_newer_verdict(edge: dict[str, Any]) -> None:
    case = edge["revision_2_then_1"]
    assert case["retry_of_revision_1"] == "already loaded"
    assert case["day_revision"] == 2
    assert case["day_state"] == "publishable"
    assert case["revision_2_age_minutes"] == 3010  # 130 + 2 days of 1,440
    assert case["results_by_revision"] == {
        "1": {"superseded": True, "rows": 5},
        "2": {"superseded": False, "rows": 5},
    }


def test_a_ride_ending_after_the_load_fails_freshness(edge: dict[str, Any]) -> None:
    case = edge["event_after_load"]
    assert case["age_minutes"] == -30  # ends 02:30, loaded 02:00
    assert verdicts(case["results"])[-1] == "fail"


@pytest.mark.parametrize(
    ("revision", "age", "verdict"),
    [
        (1, 0, "pass"),
        (1, 180, "pass"),
        (1, 181, "fail"),
        (1, -1, "fail"),
        (1, None, "not_evaluated"),
        (2, 0, "pass"),
        (2, 3010, "pass"),
        (2, -1, "fail"),
    ],
)
def test_freshness_rule(revision: int, age: int | None, verdict: str) -> None:
    assert quality.freshness_verdict(revision, age) == verdict


def test_unlisted_rides_fail_completeness() -> None:
    con = quality.connect()
    rides = quality.rides()[:2]
    digest = quality.send_manifest(con, 1, [rides[0]["ride_id"]])
    quality.load(con, 1, rides, digest, quality.LOADED_AT)
    first = quality.check(con, 1)[0]
    assert (first["failing"], first["verdict"]) == (1, "fail")


def test_a_revision_2_manifest_makes_the_day_provisional_again() -> None:
    con = quality.connect()
    rides = quality.rides()[:2]
    ids = [r["ride_id"] for r in rides]
    quality.load(con, 1, rides, quality.send_manifest(con, 1, ids), quality.LOADED_AT)
    quality.check(con, 1)
    assert quality.day_verdict(con) != {"revision": 1, "state": "provisional"}
    quality.send_manifest(con, 2, ids)
    assert quality.day_verdict(con) == {"revision": 2, "state": "provisional"}
    # revision 1's five verdicts stay
    assert con.execute("SELECT count(*) FROM results WHERE revision = 1").fetchone() == (5,)


def test_rerun_writes_the_same_committed_bytes(out: dict[str, Any]) -> None:
    assert sorted(out) == ["checks.json", "edge-cases.json"]
    again = capture_quality_checks.capture()
    for name, value in out.items():
        assert capture_quality_checks.dump(again[name]) == capture_quality_checks.dump(value)
        assert (DATA / name).read_bytes() == capture_quality_checks.dump(value).encode()
        assert json.loads((DATA / name).read_text("utf-8")) == value
