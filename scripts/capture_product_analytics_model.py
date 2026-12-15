"""G19 product analytics model: a seeded music-streaming app modeled and measured on DuckDB.

`uv run python scripts/capture_product_analytics_model.py` writes
data/product-analytics-model/capture.json. No Docker, no wall clock: every row comes from the
seeded generator in src/sdde/product_analytics.py, so a rerun writes the same file byte for byte.
`--mutate` writes results/g19/mutant-g19-<name>.json instead, from a model with one rule taken out;
the capture tests must fail against each:
  stream     every play counts as a stream (a threshold of 0 ms instead of 30,000)
  late-rule  a build marks only the days of its plays, not those its listener and track rows cover
  repeats    every account, plan change and credit a source sent is kept, resent ones included
  stamp      a build takes the rows stamped after the last build, not the loads not yet built
  high-water a build takes the loads above the highest id built and records them before it runs
  horizon    raw events expire without the build being told, so it rebuilds days it cannot
"""

import argparse
import json
from pathlib import Path
from typing import Any

import duckdb

from sdde import product_analytics as pam

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "product-analytics-model" / "capture.json"
MUTANTS = ROOT / "results" / "g19"
PRINTED = (
    "batch",
    "dim_user",
    "touched",
    "events_clean",
    "play",
    "fact_play",
    "sessions",
    "user_day",
    "done",
    "retention",
)
# The model steps each mutation replaces, by the rebuild.sql variant that replaces them.
MUTATIONS = {
    "late-rule": "events_only",
    "repeats": "repeated",
    "stamp": "stamp",
    "high-water": "high_water",
    "horizon": "horizon",
}


def capture(stream_ms: int = pam.STREAM_MS, mutate: dict[str, str] | None = None) -> dict[str, Any]:
    version = duckdb.connect().execute("select version()").fetchone()
    assert version is not None
    model = pam.steps("model")
    out = {
        "kind": "duckdb run",
        "engine": f"DuckDB {version[0]}",
        "seed": pam.SEED,
        "stream_ms": stream_ms,
        "sql": {name: model[name] for name in PRINTED},
        **pam.run(pam.generate(), stream_ms, mutate),
    }
    return json.loads(json.dumps(out))  # the same plain values a reader of the file gets


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--mutate", choices=("stream", *MUTATIONS), help="take one rule out of the model"
    )
    args = parser.parse_args()
    path = MUTANTS / f"mutant-g19-{args.mutate}.json" if args.mutate else OUT
    path.parent.mkdir(parents=True, exist_ok=True)
    if args.mutate in MUTATIONS:
        out = capture(mutate=pam.swaps(MUTATIONS[args.mutate]))
    else:
        out = capture(0 if args.mutate == "stream" else pam.STREAM_MS)
    path.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {path.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
