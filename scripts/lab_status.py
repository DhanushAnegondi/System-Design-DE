"""Write the lab status per lab id and theme from review verdicts and the user's approvals.

draft: no verdict, or the last VERDICT line is FAIL. parity-passed: the last VERDICT line is PASS.
user-approved: also an approvals line dated on or after that verdict.
Stdlib only: the site's prebuild runs it.
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
THEMES = ("light", "dark")
DATE = r"\d{4}-\d{2}-\d{2}"
# `<lab-id> <theme> approved <YYYY-MM-DD> "<user's words>"`
APPROVAL = re.compile(rf'^(\S+) (light|dark) approved ({DATE}) ".+"\s*$', re.MULTILINE)


def last_verdict(review: Path) -> tuple[str, str] | None:
    """(PASS or FAIL, date) of the last VERDICT line; None without one.

    The date is the nearest heading above that carries one. A first verdict has none ("") and so is
    older than any approval; later verdicts are appended under dated headings.
    """
    date, found = "", None
    for line in review.read_text(encoding="utf-8-sig").splitlines():
        if line.startswith("#") and (match := re.search(DATE, line)):
            date = match.group()
        elif line.startswith("VERDICT:"):
            words = line.removeprefix("VERDICT:").split()
            if not words or words[0] not in ("PASS", "FAIL"):
                raise ValueError(f"{review}: verdict is neither PASS nor FAIL: {line!r}")
            found = (words[0], date)
    return found


def lab_status(reviews: Path, approvals: Path) -> dict[str, dict[str, str]]:
    if not reviews.is_dir():
        raise ValueError(f"no review folder: {reviews}")
    text = approvals.read_text(encoding="utf-8-sig") if approvals.exists() else ""
    approved: dict[tuple[str, str], str] = {}
    for lab_id, theme, date in APPROVAL.findall(text):
        approved[lab_id, theme] = max(date, approved.get((lab_id, theme), ""))

    status: dict[str, dict[str, str]] = {}
    for lab_id, _ in approved:
        status[lab_id] = dict.fromkeys(THEMES, "draft")
    for theme in THEMES:
        for review in reviews.glob(f"*-{theme}.md"):
            lab_id = review.stem.removesuffix(f"-{theme}")
            entry = status.setdefault(lab_id, dict.fromkeys(THEMES, "draft"))
            verdict = last_verdict(review)
            if verdict is None or verdict[0] != "PASS":
                continue
            on = approved.get((lab_id, theme))
            entry[theme] = "user-approved" if on and on >= verdict[1] else "parity-passed"
    return status


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reviews", type=Path)
    parser.add_argument("--approvals", type=Path, default=ROOT / "docs" / "lab" / "approvals.md")
    parser.add_argument(
        "--out", type=Path, default=ROOT / "site" / "src" / "generated" / "lab-status.json"
    )
    args = parser.parse_args()  # exits 2 on a bad argument
    default = ROOT / "results" / "sprint-1" / "review" / "lab"
    try:
        # The public copy ships no results/: no default folder means no reviews.
        # A named folder must exist.
        if args.reviews is None and not default.is_dir():
            status = {}
        else:
            status = lab_status(args.reviews or default, args.approvals)
    except ValueError as error:
        print(f"lab_status: {error}", file=sys.stderr)
        return 1
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(status, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"lab_status: {len(status)} lab ids to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
