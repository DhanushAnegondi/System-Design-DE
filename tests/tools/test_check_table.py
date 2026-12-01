"""scripts/check_table.py over the captured idempotent table."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from check_table import OUT, collect  # noqa: E402

from sdde.capture import spark  # noqa: E402


@pytest.fixture(scope="module")
def found() -> dict:
    return collect()


def test_the_three_row_counts_agree_with_the_captured_totals(found) -> None:
    totals = json.loads(
        (OUT.parents[1] / "captured/iceberg/idempotent/step_08_backfill/verify.json").read_text(
            "utf-8"
        )
    )
    expected = totals["010_totals"][0]["row_count"]
    assert found["counts"]["rows"] == [
        {"scanned": expected, "in_files": expected, "in_snapshot": expected}
    ]


def test_the_row_drop_rule_returns_only_the_delete_half_of_the_backfill(found) -> None:
    drops = found["row_drops"]["rows"]
    assert [row["operation"] for row in drops] == ["delete"]
    assert drops[0]["change"] < 0
    assert len(found["snapshots"]["rows"]) == 5  # the snapshots left after expiry


def test_the_committed_file_is_what_a_run_writes(found) -> None:
    assert json.loads(OUT.read_text("utf-8")) == found


def test_each_check_records_its_columns_even_with_no_rows(found) -> None:
    assert found["counts"]["columns"] == ["scanned", "in_files", "in_snapshot"]
    assert found["row_drops"]["columns"][0] == "operation"


def test_the_file_count_ignores_delete_files(found) -> None:
    # 10 data records and a delete file of 2: the table holds 8.
    tables = {
        "orders": {"sql": "select * from range(8)"},
        "files": {"sql": "select * from values (0, 10), (1, 2) as t(content, record_count)"},
        "snapshots": {"sql": "select map('total-records', '10') as summary, 1 as committed_at"},
    }
    _, [ran] = spark.run([{"tables": tables, "queries": {"q": found["counts"]["sql"]}}])
    assert ran["q"]["rows"][0][:2] == [8, 10]
