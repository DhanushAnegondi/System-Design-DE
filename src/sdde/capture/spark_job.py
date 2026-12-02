"""Runs inside the apache/spark container: /job/request.json in, /job/response.json out.

Started by sdde.capture.spark with spark-submit; the image has Python 3.10 and pyspark.
"""

# pyspark is in the container image, not in this project's environment.
# pyright: reportMissingImports=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false
# pyright: reportUnknownParameterType=false, reportMissingParameterType=false

import json
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

from pyspark.sql import SparkSession

JOB = Path("/job")


def plain(value):
    if isinstance(value, datetime):  # TZ and the session time zone are both UTC
        return value.strftime("%Y-%m-%dT%H:%M:%SZ")
    if isinstance(value, (date, Decimal)):
        return str(value)
    if value is None or isinstance(value, (str, int)):
        return value
    raise TypeError(f"{type(value).__name__} is not captured")


def frame(session, spec):
    if "sql" in spec:
        return session.sql(spec["sql"])
    if spec.get("parquet"):
        return session.read.parquet(*spec["parquet"])
    columns = spec["columns"]
    if "csv" in spec:
        text = session.read.option("header", True).option("mode", "FAILFAST").csv(spec["csv"])
        # ANSI mode, the default, fails a value that does not fit instead of nulling it.
        return text.selectExpr(*[f"cast({c} as {kind}) as {c}" for c, kind in columns.items()])
    return session.createDataFrame([], ", ".join(f"{c} {kind}" for c, kind in columns.items()))


def main():
    spark = (
        SparkSession.builder.appName("sdde-capture")
        .config("spark.sql.session.timeZone", "UTC")
        .config("spark.sql.shuffle.partitions", "1")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )
    results = []
    for job in json.loads((JOB / "request.json").read_text("utf-8"))["jobs"]:
        session = spark.newSession()  # its own temporary views
        for view, spec in job["tables"].items():
            frame(session, spec).createOrReplaceTempView(view)
        for statement in job.get("setup", []):
            session.sql(statement)
        found = {}
        for name, query in job["queries"].items():
            result = session.sql(query)
            rows = [[plain(v) for v in row] for row in result.collect()]
            found[name] = {"columns": result.columns, "rows": rows}
        results.append(found)
    (JOB / "response.json").write_text(
        json.dumps({"spark": spark.version, "results": results}), encoding="utf-8"
    )
    spark.stop()


if __name__ == "__main__":
    main()
