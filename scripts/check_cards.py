"""Check every source card's quote against its page.

Exit 0: all quotes found. 1: a card failed. 3: none failed but a page was not read. 2: usage.
"""

import argparse
import io
import sys
from collections import Counter
from pathlib import Path

from sdde import cards

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources", type=Path, default=ROOT / "content" / "sources")
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache" / "cards")
    parser.add_argument("--offline", action="store_true", help="read cached pages only")
    args = parser.parse_args()
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")  # pyright: ignore[reportUnknownMemberType]
    results = cards.check(args.sources, args.cache, args.offline)
    if not results:
        print(f"error: no cards under {args.sources}", file=sys.stderr)
        return 2
    for result in results:
        read = f" (page read {result.fetched})" if result.fetched else ""
        detail = f": {result.detail}" if result.detail else ""
        print(f"{result.status} {result.card.relative_to(args.sources).as_posix()}{read}{detail}")
    count = Counter(r.status for r in results)
    print(
        f"{count['passed']} passed, {count['failed']} failed, "
        f"{count['unchecked']} unchecked, {count['no-quote']} no-quote"
    )
    return 1 if count["failed"] else 3 if count["unchecked"] else 0


if __name__ == "__main__":
    sys.exit(main())
