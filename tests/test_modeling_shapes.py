"""M5 capture. Expected values are worked by hand from the claim sheet's practice rows and from the
300-row rule: account k has country DE, FR, US by (k-1)%3; invoice n belongs to account (n-1)%20+1
and bills 10*((n-1)%9+1) euros."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "shapes" / "captured" / "capture.json"
LAYOUTS = ("star", "snowflake", "obt")
BY_REGION_PERIOD = [
    ["AMER", "annual", 600],
    ["AMER", "monthly", 70],
    ["EMEA", "annual", 1500],
    ["EMEA", "monthly", 230],
]
AFTER_CORRECTION = [
    ["AMER", "annual", 600],
    ["AMER", "monthly", 70],
    ["DACH", "annual", 300],
    ["DACH", "monthly", 230],
    ["EMEA", "annual", 1200],
]
AT_THE_TIME = [["AMER", 710], ["EMEA", 1730]]
TODAY = [["AMER", 1160], ["EMEA", 1280]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_same_question_same_rows_per_group(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    queries = cap["practice"]["queries"]
    for layout in LAYOUTS:
        assert queries[layout]["rows"] == BY_REGION_PERIOD, layout
    assert {name: queries[name]["joins"] for name in LAYOUTS} == {
        "star": 2,
        "snowflake": 3,
        "obt": 0,
    }


def test_region_correction_rows_and_result(cap: Any) -> None:
    correction = cap["practice"]["correction"]
    assert {name: correction[name]["rows_changed"] for name in LAYOUTS} == {
        "snowflake": 1,
        "star": 2,
        "obt": 4,
    }
    for layout in LAYOUTS:
        assert correction[layout]["rows"] == AFTER_CORRECTION, layout


def test_value_at_the_time_and_today(cap: Any) -> None:
    # Starts from the original rows: no DACH may leak in from the correction.
    history = cap["practice"]["history"]
    assert history["at_time"] == AT_THE_TIME
    assert history["today"] == TODAY
    assert history["wide_query_at_time"] == AT_THE_TIME
    assert history["wide_query_today"] == TODAY
    assert history["obt_written_at_load"] == AT_THE_TIME
    assert history["obt_old_rows_changed_by_the_move"] == 0
    assert history["obt_joined_to_current_account"] == TODAY
    assert history["obt_rows_rewritten_for_today"] == 3
    assert history["obt_after_rewrite"] == TODAY


def test_seats_are_counted_once_per_invoice(cap: Any) -> None:
    assert cap["practice"]["seats"] == {"one_big_table_sum": 40, "one_row_per_account_sum": 18}


def test_sized_fixture(cap: Any) -> None:
    sized = cap["sized"]
    rows = {name: t["rows"] for name, t in sized["tables"].items()}
    assert rows == {
        "fct_invoice": 300,
        "dim_account": 20,
        "dim_plan": 3,
        "dim_account_snow": 20,
        "dim_country": 3,
        "obt_invoice": 300,
    }
    for name, table in sized["tables"].items():
        assert 0 < table["relation_size"] < table["total_size"], name  # total adds the key index
        assert table["indexes"] == [f"{name}_pkey"], name
    results = [sized["results"][layout] for layout in LAYOUTS]
    assert results[0] == results[1] == results[2]
    assert len(results[0]) == 6  # EMEA and AMER, each with three billing periods
    assert sum(row[2] for row in results[0]) == 33 * 450 + 60
    for layout in LAYOUTS:
        plan = "\n".join(sized["explain"][layout])
        assert "Buffers:" in plan and "actual rows" in plan, layout
        assert "actual time" not in plan and "Execution Time" not in plan, layout


def test_mass_update_leaves_dead_row_versions_until_vacuum(cap: Any) -> None:
    correction = cap["sized"]["correction"]
    assert {name: c["rows_changed"] for name, c in correction.items()} == {
        "dim_country": 1,
        "dim_account": 7,
        "obt_invoice": 7 * 15,
    }
    for name, c in correction.items():
        assert c["before_update"]["dead_tuples"] == 0, name
        assert c["after_update"]["dead_tuples"] == c["rows_changed"], name
        assert c["after_vacuum"]["dead_tuples"] == 0, name
        for step in ("before_update", "after_update", "after_vacuum"):
            assert c[step]["relation_size"] > 0 and c[step]["total_size"] > 0, name


def test_estimate(cap: Any) -> None:
    assert cap["estimate"] == {
        "attribute_bytes_one_big_table": 10_000_000_000,
        "attribute_bytes_dimension": 100_000_000,
        "rows_rewritten_star": 50_000,
        "rows_rewritten_one_big_table": 5_000_000,
    }
