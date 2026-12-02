"""Capture the orders Delta transaction log with delta-rs."""

import argparse
import sys
from pathlib import Path

from sdde.capture import delta, iceberg

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    default = ROOT / "data/orders/captured"
    parser.add_argument("--captured", type=Path, default=default)
    parser.add_argument("--out", type=Path, default=default)
    args = parser.parse_args()
    try:
        written = delta.capture(iceberg.read_inputs(args.captured), args.out)
    except (iceberg.InputError, OSError, ValueError, RuntimeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    print(f"wrote {written} entries under {args.out / 'delta'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
