"""The SQL a page shows: one keyword casing, no repeated column list, the same rows as captured."""

import json
import re
from pathlib import Path

import pytest

from sdde.capture import spark
from sdde.capture.readable import CSV_TYPES, TARGET_TYPES

ROOT = Path(__file__).resolve().parents[2]
CAPTURED = ROOT / "data" / "orders" / "captured"
SHOWN = [
    *sorted((ROOT / "sql" / "observe").glob("*.sql")),
    *sorted((ROOT / "sql" / "verify").glob("*.sql")),
    *sorted((ROOT / "sql" / "source-target-reconciliation").glob("*.sql")),
    ROOT / "sql" / "source" / "010_extract_window.sql",
]
ROW_DIFF = ROOT / "sql" / "verify" / "030_diff_source.sql"
KEYWORDS = (
    "select|from|where|group by|order by|having|union|all|except|as|with|over|limit|and|desc|bigint"
)


@pytest.mark.parametrize("path", SHOWN, ids=lambda p: p.name)
def test_keywords_are_lower_case(path: Path) -> None:
    code = re.sub(r"--.*|'[^']*'", "", path.read_text("utf-8"))
    assert [w for w in re.findall(rf"(?i)\b(?:{KEYWORDS})\b", code) if w != w.lower()] == []


def test_row_diff_does_not_repeat_the_column_list() -> None:
    assert len(re.findall(r"\bcustomer_id\b", ROW_DIFF.read_text("utf-8"))) <= 1


LOADS = ["idempotent", "naive"]
# The last two steps are where the row diff returns rows.
STEPS = ["load_0003_run2", "backfill"]


def _folder(load: str, step: str) -> Path:
    [folder] = (CAPTURED / "iceberg" / load).glob(f"step_*_{step}")
    return folder


def _job(folder: Path) -> spark.Job:
    current = json.loads((folder / "metadata.json").read_text("utf-8"))["current-snapshot-id"]
    files = json.loads((folder / "files.json").read_text("utf-8"))[str(current)]
    source = CAPTURED / "source" / "after_load_0003.csv"
    tables = {
        "source": {"csv": source, "columns": CSV_TYPES},
        "target": {"parquet": [CAPTURED / f["path"] for f in files], "columns": TARGET_TYPES},
    }
    return {"tables": tables, "queries": {"diff": ROW_DIFF.read_text("utf-8")}}


@pytest.fixture(scope="module")
def ran() -> dict[tuple[str, str], list[dict[str, object]]]:
    cases = [(load, step) for load in LOADS for step in STEPS]
    _, results = spark.run([_job(_folder(*case)) for case in cases])
    return {case: spark.records(r["diff"]) for case, r in zip(cases, results, strict=True)}


@pytest.mark.docker
@pytest.mark.parametrize("load", LOADS)
@pytest.mark.parametrize("step", STEPS)
def test_row_diff_returns_the_captured_rows(
    ran: dict[tuple[str, str], list[dict[str, object]]], load: str, step: str
) -> None:
    captured = json.loads((_folder(load, step) / "verify.json").read_text("utf-8"))
    assert ran[load, step] == captured["030_diff_source"]
