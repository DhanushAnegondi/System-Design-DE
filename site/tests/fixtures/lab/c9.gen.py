"""Write c9.json: the concept trace, with Step.live, and every readable file it references.

Run from the repo root: uv run python site/tests/fixtures/lab/c9.gen.py
Shapes follow ledger/2026-11-25/draft-contract.md sections 1 and 2. shortcut: a lab copy of what
`make site-data` writes; import site/src/generated instead once that lands.
"""

import json
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

from sdde.trace.build import _value

ROOT = Path(__file__).resolve().parents[4]
ORDERS = ROOT / "data/orders"
OUT = Path(__file__).with_name("c9.json")
PREFIX = "data/orders/"


def read(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def exact(value: Any) -> Any:
    """Integers a JavaScript number cannot hold become strings, digits unchanged."""
    if isinstance(value, dict):
        return {key: exact(item) for key, item in value.items()}
    if isinstance(value, list):
        return [exact(item) for item in value]
    if isinstance(value, int) and not isinstance(value, bool) and abs(value) > 2**53 - 1:
        return str(value)
    return value


def main() -> None:
    trace = read(ORDERS / "captured/traces/concept-commit-overwrite.json")
    views: dict[str, Any] = {}
    live: list[str] = []
    for step in trace["steps"]:
        refs = [f["view"] for f in step["diff"]["files"] if "view" in f]
        refs += [step["view"]] if "view" in step else []
        if "sql" in step:
            path = step["sql"]["path"]
            views[path] = (ORDERS / path).read_text(encoding="utf-8")
        for ref in refs:
            key = ref.removeprefix(PREFIX)
            views[key] = exact(read(ORDERS / key))
        main_move = next(
            (p for p in step["diff"]["pointers"] if p["name"].startswith("main:")), None
        )
        if main_move:
            # The step folder is the one that holds this step's catalog view.
            folder = next(f["view"] for f in step["diff"]["files"] if f["kind"] == "catalog")
            files = read((ORDERS / folder.removeprefix(PREFIX)).parent / "files.json")
            live = sorted(entry["path"] for entry in files.get(main_move["to"] or "", []))
        # Once the builder writes Step.live, it must agree with files.json read here.
        assert step.setdefault("live", live) == live, (
            f"{step['id']}: trace live differs from files.json"
        )

        for change in step["diff"]["files"]:
            if change["kind"] != "data":
                continue
            parquet = ORDERS / "captured" / change["path"]
            if not parquet.exists():
                continue
            table = pq.ParquetFile(parquet).read()
            views[f"rows/{change['path']}.json"] = {
                "columns": table.column_names,
                "rows": [
                    {k: _value(v) for k, v in row.items()} for row in table.slice(0, 8).to_pylist()
                ],
                "total": table.num_rows,
            }

    OUT.write_text(
        json.dumps({"trace": trace, "views": views}, separators=(",", ":")) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    rows = sum(1 for key in views if key.startswith("rows/"))
    print(f"{OUT.name}: {len(trace['steps'])} steps, {len(views)} views,", end=" ")
    print(f"{rows} data files with rows, {OUT.stat().st_size} bytes")
    for step in trace["steps"]:
        print(f"  {step['index']:>2} {step['id']:<24} live {len(step['live'])}")


if __name__ == "__main__":
    main()
