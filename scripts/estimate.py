"""`make estimate`: write a topic's sizing estimates computed from its stated assumptions."""

import argparse
import re
import sys
from pathlib import Path

from sdde.data import estimate

ROOT = Path(__file__).resolve().parents[1]


def slug(value: str) -> str:
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", value):
        raise argparse.ArgumentTypeError(f"not a topic slug: {value!r}")
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--topic", type=slug, default="orders", help="folder under data/")
    parser.add_argument("--assumptions", type=Path, help="default data/<topic>/assumptions.yaml")
    parser.add_argument("--out", type=Path, help="default data/<topic>/derived/estimate.json")
    args = parser.parse_args()  # exits 2 on a bad argument
    topic = ROOT / "data" / args.topic
    source: Path = args.assumptions or topic / "assumptions.yaml"
    out: Path = args.out or topic / "derived" / "estimate.json"
    try:
        data = estimate.render(estimate.load(source))
    except estimate.EstimateError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    try:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(data)
    except OSError as exc:
        print(f"error: cannot write {out}: {exc}", file=sys.stderr)
        return 1
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
