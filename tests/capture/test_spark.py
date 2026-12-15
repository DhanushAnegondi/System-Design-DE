"""The Spark runner: committed SQL in real Apache Spark, in Docker, on files from this machine."""

from pathlib import Path
from typing import Any

import pytest

from sdde.capture import spark

pytestmark = pytest.mark.docker

COLUMNS = {"id": "string", "amount": "decimal(10,2)", "at": "timestamp"}
CSV = """id,amount,at
a,10.00,2026-11-23 09:00:00+00
a,10.00,2026-11-23 09:00:00+00
b,5.50,2026-11-24 00:00:00+00
"""


def test_copies_are_kept_values_are_json_ready_and_jobs_are_isolated(tmp_path: Path) -> None:
    path = tmp_path / "rows ( x ).csv"
    path.write_text(CSV, encoding="utf-8")
    tables: dict[str, dict[str, Any]] = {
        "t": {"csv": path, "columns": COLUMNS},
        "none": {"parquet": [], "columns": COLUMNS},
    }
    queries = {
        "extra": "select * from t except all select * from t where id = 'b'",
        "days": "select cast(at as date) as day, sum(amount) as amount from t group by day"
        " order by day",
        "empty": "select count(*) as n, coalesce(sum(amount), 0) as amount from none",
        "stamp": "select max(at) as at, null as nothing from t",
    }
    version, [first, second] = spark.run(
        [{"tables": tables, "queries": queries}, {"tables": {}, "queries": {"t": "show tables"}}]
    )
    assert version.startswith("4.1.")
    stamp = "2026-11-23T09:00:00Z"
    # By hand: both copies of "a" are left once "b" is taken away.
    assert spark.records(first["extra"]) == [{"id": "a", "amount": "10.00", "at": stamp}] * 2
    assert spark.records(first["days"]) == [
        {"day": "2026-11-23", "amount": "20.00"},
        {"day": "2026-11-24", "amount": "5.50"},
    ]
    assert spark.records(first["empty"]) == [{"n": 0, "amount": "0.00"}]
    assert spark.records(first["stamp"]) == [{"at": "2026-11-24T00:00:00Z", "nothing": None}]
    assert second["t"]["rows"] == []  # the first job's views are gone


def test_a_value_that_does_not_fit_its_column_stops_the_run(tmp_path: Path) -> None:
    path = tmp_path / "bad.csv"
    path.write_text("id,amount,at\na,ten,2026-11-23 09:00:00+00\n", encoding="utf-8")
    job = {"tables": {"t": {"csv": path, "columns": COLUMNS}}, "queries": {"q": "select * from t"}}
    with pytest.raises(spark.SparkError, match="CAST_INVALID_INPUT"):
        spark.run([job])
