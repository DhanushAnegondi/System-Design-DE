"""Print the per-agent summary of a run log. Default: the newest ledger/<date>/runs.jsonl.

Without a path, also writes results/run-report.md: that summary plus tokens and tool calls
per Claude Code session (CLAUDE_PROJECTS overrides ~/.claude/projects).
--all puts every run of every ledger day and a per-model table in place of the latest log.
"""

import argparse
import os
import sys
from pathlib import Path

from sdde.obs.report import newest_runs, render
from sdde.obs.transcripts import render_runs, render_sessions

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="?", type=Path)
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    if args.all and args.runs:
        parser.error("--all reads every ledger log; give no path")
    given: Path | None = args.runs
    path = given or newest_runs(ROOT / "ledger")
    if path is None or not path.is_file():
        print(f"no run log: {path or ROOT / 'ledger'}", file=sys.stderr)
        return 2
    # Bytes, so a Windows console code page cannot fail on non-ASCII log text.
    summary = render(path)
    if not args.all:
        sys.stdout.buffer.write(summary.encode("utf-8"))
    if given is None:
        projects = Path(os.environ.get("CLAUDE_PROJECTS") or Path.home() / ".claude" / "projects")
        logs = sorted((ROOT / "ledger").glob("????-??-??/runs.jsonl"))
        if args.all:
            body = render_runs(projects, ROOT, logs)
            sys.stdout.buffer.write(body.encode("utf-8"))
        else:
            body = f"## Latest run log ({path.parent.name})\n\n{summary}"
        head = f"# Run report\n\n{body}\n"
        out = ROOT / "results" / "run-report.md"
        out.parent.mkdir(exist_ok=True)
        report = head + render_sessions(projects, ROOT, logs)
        out.write_text(report, encoding="utf-8", newline="\n")
        print(f"wrote {out}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
