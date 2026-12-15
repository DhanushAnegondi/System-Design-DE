"""scripts/check_table.py over the captured idempotent table."""

import json
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from check_table import OUT, collect  # noqa: E402

from sdde.capture import spark  # noqa: E402

CATALOG = ROOT / "data" / "orders" / "captured" / "warehouse" / "idempotent" / "catalog.db"


@pytest.fixture(scope="module")
def found() -> dict[str, Any]:
    # catalog.db holds absolute local paths, so the public repo does not ship it.
    if not CATALOG.is_file():
        pytest.skip("needs the captured catalog.db (not published); run make capture-iceberg")
    return collect()


def test_a_missing_catalog_is_an_error_and_creates_nothing(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError, match="make capture-iceberg"):
        collect(tmp_path)
    assert list(tmp_path.iterdir()) == []


@pytest.mark.docker
def test_the_three_row_counts_agree_with_the_captured_files(found: dict[str, Any]) -> None:
    # Every row, counted or not: the backfill keeps excluded orders, so 010_totals is smaller.
    step = OUT.parents[1] / "captured/iceberg/idempotent/step_08_backfill"
    current = json.loads((step / "metadata.json").read_text("utf-8"))["current-snapshot-id"]
    files = json.loads((step / "files.json").read_text("utf-8"))[str(current)]
    expected = sum(f["records"] for f in files)
    assert found["counts"]["rows"] == [
        {"scanned": expected, "in_files": expected, "in_snapshot": expected}
    ]


@pytest.mark.docker
def test_the_row_drop_rule_returns_only_the_delete_half_of_the_backfill(
    found: dict[str, Any],
) -> None:
    drops = found["row_drops"]["rows"]
    assert [row["operation"] for row in drops] == ["delete"]
    assert drops[0]["change"] < 0
    assert len(found["snapshots"]["rows"]) == 5  # the snapshots left after expiry


@pytest.mark.docker
def test_the_committed_file_is_what_a_run_writes(found: dict[str, Any]) -> None:
    assert json.loads(OUT.read_text("utf-8")) == found


@pytest.mark.docker
def test_each_check_records_its_columns_even_with_no_rows(found: dict[str, Any]) -> None:
    assert found["counts"]["columns"] == ["scanned", "in_files", "in_snapshot"]
    assert found["row_drops"]["columns"][0] == "operation"


@pytest.mark.docker
def test_the_file_count_ignores_delete_files() -> None:
    # 10 data records and a delete file of 2: the table holds 8.
    tables = {
        "orders": {"sql": "select * from range(8)"},
        "files": {"sql": "select * from values (0, 10), (1, 2) as t(content, record_count)"},
        "snapshots": {"sql": "select map('total-records', '10') as summary, 1 as committed_at"},
    }
    sql = (ROOT / "sql" / "observe" / "001_counts_agree.sql").read_text("utf-8")
    _, [ran] = spark.run([{"tables": tables, "queries": {"q": sql}}])
    assert ran["q"]["rows"][0][:2] == [8, 10]
