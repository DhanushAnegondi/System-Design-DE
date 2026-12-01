"""Per-agent summary of an agent run log (ledger/<date>/runs.jsonl).

Rows are hand-assembled by the lead, so every key is optional and unknown keys are ignored.
"""

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any, cast

Run = dict[str, Any]

COLUMNS = (
    "agent",
    "runs",
    "status",
    "steps",
    "steps/budget",
    "over budget",
    "tokens",
    "duration_s",
    "errors",
)


def newest_runs(ledger: Path) -> Path | None:
    """The runs.jsonl of the latest <date> folder; ISO dates sort as text."""
    return max(ledger.glob("????-??-??/runs.jsonl"), default=None, key=lambda p: p.parent.name)


def load(path: Path) -> tuple[list[Run], list[str]]:
    """Runs in file order, plus one note per line that is not a JSON object."""
    runs: list[Run] = []
    bad: list[str] = []
    for number, raw in enumerate(path.read_bytes().removeprefix(b"\xef\xbb\xbf").splitlines(), 1):
        if not raw.strip():
            continue
        try:
            value: object = json.loads(raw.decode("utf-8"))
        except UnicodeDecodeError:
            bad.append(f"line {number}: not UTF-8")
        except json.JSONDecodeError:
            bad.append(f"line {number}: not valid JSON")
        else:
            if isinstance(value, dict):
                runs.append(cast(Run, value))
            else:
                bad.append(f"line {number}: not a JSON object")
    return runs, bad


def recorded_status(run: Run) -> str:
    status = str(run.get("status") or "unknown")
    verification = str(run.get("verification") or "").strip().lower()
    if status == "success" and verification in ("", "not verified"):
        return "failed"
    return status


def whole(value: object) -> int | None:
    return round(value) if isinstance(value, int | float) else None


def step_limit(run: Run) -> int | None:
    """Reads "10/40", "50/45 exceeded", "15", {"steps": ...} and budget_steps."""
    budget: object = run.get("budget", run.get("budget_steps"))
    if isinstance(budget, dict):
        budget = cast(Run, budget).get("steps")
    match = re.match(r"\s*(?:\d+\s*/\s*)?(\d+)", str(budget))
    return int(match[1]) if match else None


def errors_of(run: Run) -> list[str]:
    errors: object = run.get("errors") or []
    items = cast(list[object], errors) if isinstance(errors, list) else [errors]
    return [str(cast(Run, e).get("message", e) if isinstance(e, dict) else e) for e in items]


def cell(text: str) -> str:
    """Keeps a value on one line and inside its table cell."""
    return " ".join(text.split()).replace("|", "\\|")


def partial(text: str, have: int, total: int) -> str:
    """Marks a figure that only some of the runs reported."""
    if not have:
        return "-"
    return text if have == total else f"{text} ({have}/{total})"


def total_of(values: list[int | None]) -> str:
    known = [v for v in values if v is not None]
    return partial(str(sum(known)), len(known), len(values))


def agent_row(agent: str, runs: list[Run]) -> list[str]:
    statuses = Counter(recorded_status(r) for r in runs)
    steps = [whole(r.get("steps_used")) for r in runs]
    budgeted = [
        (used, limit)
        for used, r in zip(steps, runs, strict=True)
        if used is not None and (limit := step_limit(r)) is not None
    ]
    used_vs_limit = f"{sum(u for u, _ in budgeted)}/{sum(b for _, b in budgeted)}"
    return [
        agent,
        str(len(runs)),
        ", ".join(f"{status} {count}" for status, count in sorted(statuses.items())),
        total_of(steps),
        partial(used_vs_limit, len(budgeted), len(runs)),
        str(sum(used > limit for used, limit in budgeted)) if budgeted else "-",
        total_of([whole(r.get("tokens")) for r in runs]),
        total_of([whole(r.get("duration_s")) for r in runs]),
        str(sum(len(errors_of(r)) for r in runs)),
    ]


def agent_of(run: Run) -> str:
    return str(run.get("agent") or "(no agent)")


def first_failure(run: Run) -> str:
    if run.get("status") == "success":
        return "success reported without verification"
    return next(iter(errors_of(run)), "no error recorded")


def render(path: Path) -> str:
    runs, bad = load(path)
    agents: dict[str, list[Run]] = {}
    for run in runs:
        agents.setdefault(agent_of(run), []).append(run)

    lines = ["| " + " | ".join(COLUMNS) + " |", "|" + "---|" * len(COLUMNS)]
    for agent, own in sorted(agents.items()):
        lines.append("| " + " | ".join(cell(v) for v in agent_row(agent, own)) + " |")

    failures = [
        f"- {run.get('run_id', '(no run_id)')} ({agent_of(run)}, {status}): "
        + cell(first_failure(run))
        for run in runs
        if (status := recorded_status(run)) == "failed" or status.startswith("stopped_")
    ]
    lines += ["", "Failed or stopped runs (first failure):", *(failures or ["- none"])]
    lines += ["", f"Unparseable lines: {len(bad)}", *(f"- {note}" for note in bad)]
    return "\n".join(lines) + "\n"
