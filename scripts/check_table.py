"""Run sql/observe/ in Apache Spark over the captured idempotent table's own metadata (read only).

Needs Docker. PyIceberg exports the rows, the file list and the snapshots; Spark queries them.
"""

# pyarrow ships partial type stubs.
# pyright: reportMissingTypeStubs=false
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
import tempfile
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

from sdde.capture import spark
from sdde.capture.iceberg import open_catalog

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "orders" / "derived" / "table_checks.json"
WAREHOUSE = ROOT / "data" / "orders" / "captured" / "warehouse" / "idempotent"
QUERIES = {
    "counts": "001_counts_agree",
    "snapshots": "010_snapshot_log",
    "row_drops": "020_row_drop_alert",
}


def collect(warehouse: Path = WAREHOUSE) -> dict[str, dict[str, Any]]:
    """Per check: the SQL file's text, shown on the page, and the rows it returned."""
    # Opening a missing catalog would create an empty one inside the committed capture.
    if not (warehouse / "catalog.db").is_file():
        raise FileNotFoundError(f"no captured catalog at {warehouse}; run make capture-iceberg")
    sqls = {
        name: (ROOT / "sql" / "observe" / f"{name}.sql").read_text("utf-8")
        for name in QUERIES.values()
    }
    with open_catalog(warehouse) as catalog, tempfile.TemporaryDirectory() as folder:
        table = catalog.load_table("db.orders")
        snapshots = table.inspect.snapshots().select(["committed_at", "operation", "summary"])
        exported = {
            "orders": table.scan().to_arrow(),
            "files": table.inspect.files().select(["content", "record_count"]),
            "snapshots": snapshots,
        }
        tables: dict[str, Any] = {}
        for view, rows in exported.items():
            path = Path(folder) / f"{view}.parquet"
            pq.write_table(rows, path)
            tables[view] = {"parquet": [path]}
        _, [results] = spark.run([{"tables": tables, "queries": sqls}])
    found: dict[str, dict[str, Any]] = {}
    for key, name in QUERIES.items():
        columns = results[name]["columns"]
        # The summary map holds strings, so a value read from it comes back as text.
        rows = [
            {c: v if c == "operation" or v is None else int(v) for c, v in row.items()}
            for row in spark.records(results[name])
        ]
        file = f"sql/observe/{name}.sql"
        found[key] = {"file": file, "sql": sqls[name], "columns": columns, "rows": rows}
    return found


if __name__ == "__main__":
    OUT.write_text(json.dumps(collect(), indent=2) + "\n", "utf-8", newline="\n")
    print(f"wrote {OUT}")
