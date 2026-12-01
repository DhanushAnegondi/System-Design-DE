"""M6 computed example (no engine): `uv run python scripts/capture_patterns.py m6`.

Writes data/modeling/layers/computed/computed.json from sdde.layers. `--mutate` replaces the
silver rule with "last arrival wins" and writes results/batch7/mutant-m6.json.
"""

import json
import sys

from sdde import layers
from sdde.pgcapture import ROOT

OUT = ROOT / "data" / "modeling" / "layers" / "computed" / "computed.json"


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "batch7" / "mutant-m6.json" if mutate else OUT
    result = layers.computed(layers.last_arrival if mutate else layers.rebuild)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} (computed, no engine)")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
