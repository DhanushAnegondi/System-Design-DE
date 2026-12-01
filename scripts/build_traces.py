"""`make traces`: build the four traces from the capture and the captions, or fail and say why."""

# pyarrow ships no type stubs.
# pyright: reportMissingTypeStubs=false, reportUnknownMemberType=false
# pyright: reportUnknownVariableType=false, reportUnknownArgumentType=false

import argparse
import json
import sys
from pathlib import Path

import pyarrow as pa
import yaml

from sdde.trace import build
from sdde.trace.model import TraceError

ORDERS = build.ROOT / "data" / "orders"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--captured", type=Path, default=ORDERS / "captured")
    parser.add_argument("--captions", type=Path, default=ORDERS / "captions")
    parser.add_argument("--out", type=Path, help="default: <captured>/traces")
    args = parser.parse_args(argv)  # exits 2 on a bad argument
    out: Path = args.out or args.captured / "traces"

    built: dict[str, str] = {}
    for trace_id in build.TRACES:
        try:
            trace = build.build_trace(trace_id, args.captured, args.captions)
        # KeyError, IndexError, StopIteration, ValueError: a capture file lacks what is read.
        except (
            build.BuildError,
            TraceError,
            OSError,
            KeyError,
            IndexError,
            StopIteration,
            ValueError,
            yaml.YAMLError,
            pa.ArrowException,
        ) as exc:
            print(f"error: {trace_id}: {type(exc).__name__}: {exc}", file=sys.stderr)
            return 1
        built[trace_id] = json.dumps(trace, indent=2, ensure_ascii=False) + "\n"

    # Written only once all four built, so a failure never leaves a mixed set.
    try:
        out.mkdir(parents=True, exist_ok=True)
        for trace_id, text in built.items():
            (out / f"{trace_id}.json").write_bytes(text.encode("utf-8"))
    except OSError as exc:
        print(f"error: cannot write {out}: {exc}", file=sys.stderr)
        return 1
    print(f"wrote {len(built)} traces: {', '.join(built)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
