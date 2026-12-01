"""G12 revenue table quality gate: a real run of DuckDB in process on our seed.

`uv run python scripts/capture_revenue_table_quality_gate.py`. No Docker, no randomness, no wall
clock. Writes data/revenue-table-quality-gate/gate.json and edge-cases.json.
"""

import json
from pathlib import Path
from typing import Any

import duckdb

from sdde import revenue_gate as rg

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "revenue-table-quality-gate"
SQL_FILES = ("schema", "gate", "publish", "deadline", "difference")


def dump(value: Any) -> str:
    return json.dumps(value, indent=1, default=str) + "\n"  # str: dates


def capture() -> dict[str, Any]:
    version = duckdb.connect().execute("SELECT version()").fetchone()
    assert version is not None
    head: dict[str, Any] = {
        "kind": "duckdb run",
        "engine": f"DuckDB {version[0]}",
        "sql": {name: (rg.SQL / f"{name}.sql").read_text("utf-8") for name in SQL_FILES},
    }
    cases = {name: build() for name, build in rg.CASES.items()}
    out = {
        "gate": {
            **head,
            "day": str(rg.DAY),
            "lines": len(rg.LINES),
            "net_pence": sum(line[3] or 0 for line in rg.LINES),
            "attempt_1": cases["attempt_1_drops_refunds"],
            "attempt_2": cases["attempt_2_correct"],
        },
        "edge_cases": {**head, "cases": cases},
    }
    return json.loads(dump(out))  # the same plain values a reader of the file gets


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    out = capture()
    for name, key in (("gate.json", "gate"), ("edge-cases.json", "edge_cases")):
        (OUT / name).write_text(dump(out[key]), encoding="utf-8", newline="\n")
        print(f"wrote {(OUT / name).relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
