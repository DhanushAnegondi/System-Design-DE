"""M9 metrics: `uv run python scripts/build_metrics.py` (no Docker).

Writes data/modeling/metrics/computed.json from the SaaS capture. `--mutate` averages the plan
ratios instead of dividing totals and writes results/batch8/mutant-m9.json.
"""

import json
import sys
from pathlib import Path

from sdde import metrics

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "modeling" / "saas" / "captured" / "capture.json"
OUT = ROOT / "data" / "modeling" / "metrics" / "computed.json"


def main(mutate: bool = False) -> int:
    capture = json.loads(SOURCE.read_text(encoding="utf-8"))
    out = ROOT / "results" / "batch8" / "mutant-m9.json" if mutate else OUT
    head = {
        "label": "computed from the M3 capture; dbt not run",
        "source": SOURCE.relative_to(ROOT).as_posix(),
        "source_captured_at": capture["captured_at"],
        "source_server_version": capture["server_version"],
    }
    result = head | metrics.compute(capture, mutate)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} from {result['rows_read']} rows")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
