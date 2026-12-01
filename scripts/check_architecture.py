"""Check architecture data files; with no argument, every data/orders/architecture/*.yaml."""

import argparse
import sys
from pathlib import Path

from sdde.arch.validate import ROOT, validate_architecture


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="*", type=Path)
    files: list[Path] = parser.parse_args(argv).files
    files = files or sorted((ROOT / "data" / "orders" / "architecture").glob("*.yaml"))
    if not files:
        print("error: no architecture files", file=sys.stderr)
        return 1
    problems = [f"{path.name}: {p}" for path in files for p in validate_architecture(path)]
    for problem in problems:
        print(problem, file=sys.stderr)
    if not problems:
        print(f"architecture: {len(files)} file(s) valid")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
