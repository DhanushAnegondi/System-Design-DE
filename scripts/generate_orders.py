"""`make data CASE=orders`: write the orders CSV files and their manifest."""

import argparse
import sys
from pathlib import Path

from sdde.data import orders

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--assumptions", type=Path, default=ROOT / "data" / "orders" / "assumptions.yaml"
    )
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "orders" / "generated")
    args = parser.parse_args()  # exits 2 on a bad argument
    try:
        seed = orders.load_seed(args.assumptions)
    except orders.AssumptionsError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    files = orders.build(seed)
    try:
        orders.write(files, args.out)
    except OSError as exc:
        print(f"error: cannot write {args.out}: {exc}", file=sys.stderr)
        return 1
    print(f"wrote {len(files)} files to {args.out} (seed {seed})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
