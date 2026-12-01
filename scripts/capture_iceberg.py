"""`make capture-iceberg`: load the captured extracts into Iceberg and record every step.

Needs Docker: Apache Spark runs sql/verify/ over each step.
"""

# pyarrow ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false

import argparse
import sys
from pathlib import Path

import pyarrow as pa
from pyiceberg.exceptions import CommitFailedException, NotInstalledError
from sqlalchemy.exc import SQLAlchemyError

from sdde.capture import iceberg
from sdde.capture.spark import SparkError

ROOT = Path(__file__).resolve().parents[1]


def fail(code: int, message: str) -> int:
    print(f"error: {message}", file=sys.stderr)
    return code


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    default = ROOT / "data" / "orders" / "captured"
    parser.add_argument("--captured", type=Path, default=default, help="holds extract/ and source/")
    parser.add_argument(
        "--out", type=Path, default=default, help="its iceberg/ and warehouse/ are replaced"
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="re-run only the Spark checks over the capture already in --out",
    )
    args = parser.parse_args()  # exits 2 on a bad argument
    try:
        inputs = iceberg.read_inputs(args.captured)
    except iceberg.InputError as exc:
        return fail(2, str(exc))

    try:
        run = iceberg.reverify if args.verify_only else iceberg.capture
        written = run(inputs, args.out)
    except OSError as exc:
        return fail(1, f"cannot write {args.out}: {exc}")
    except (
        iceberg.CaptureError,
        SparkError,
        pa.ArrowException,
        SQLAlchemyError,
        CommitFailedException,
        NotInstalledError,
    ) as exc:
        return fail(1, f"capture failed: {exc}")
    shown = args.out.relative_to(ROOT).as_posix() if args.out.is_relative_to(ROOT) else args.out
    print(f"wrote {written} readable files under {shown}/iceberg")
    return 0


if __name__ == "__main__":
    sys.exit(main())
