"""Tokens and tool calls per Claude Code session of one workspace.

Only counts, tool names, model names, run_id and the session title leave a transcript;
prompt text, tool input and tool output are never copied.
"""

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any, cast

from sdde.obs.report import Run, cell, load, recorded_status, step_limit, total_of, whole

USAGE = ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens")
RUN_ID = re.compile(r"TRACE_CONTEXT.{0,40}?run_id\W{1,4}([\w.-]*\w)")


def transcripts(projects: Path, root: Path) -> list[Path]:
    """This checkout's project folder plus its t3 worktree variants, nothing else."""
    own, name = (re.sub(r"[^A-Za-z0-9]", "-", text) for text in (str(root), root.name))
    folders = {*projects.glob(own), *projects.glob(f"*-worktrees-{name}-*")}
    return sorted(file for folder in folders for file in folder.rglob("*.jsonl"))


def prompt_text(content: Any) -> str:
    """Text a person or lead sent; tool results give an empty string."""
    if isinstance(content, list):
        blocks = cast("list[dict[str, Any]]", content)
        return "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text")
    return str(content or "")


def read_session(path: Path, seen: set[str]) -> list[list[Any]]:
    """One row per model: run_id, title, session, model, 4 token counts, total, tool calls."""
    title, run_id, prompted = "-", "-", False
    usage: dict[str, tuple[str, list[int]]] = {}  # message id -> model, counts
    tools: dict[str, tuple[str, str]] = {}  # tool_use id -> model, tool name
    with path.open(encoding="utf-8", errors="replace") as lines:
        for line in lines:
            try:
                row: dict[str, Any] = json.loads(line)
            except json.JSONDecodeError:
                continue  # a running session can end in a half-written line
            message: dict[str, Any] = row.get("message") or {}
            if row.get("type") == "custom-title":
                title = row.get("customTitle") or title
            elif row.get("type") == "user" and not prompted and not row.get("isMeta"):
                if text := prompt_text(message.get("content")):
                    prompted = True
                    run_id = found[1] if (found := RUN_ID.search(text)) else "-"
            elif row.get("type") == "assistant" and message.get("id") not in seen:
                model = message.get("model", "-")
                if counts := message.get("usage"):
                    usage[message["id"]] = (model, [counts.get(key) or 0 for key in USAGE])
                blocks: list[dict[str, Any]] = message.get("content") or []
                for block in blocks:
                    if block.get("type") == "tool_use":
                        tools[block["id"]] = (model, block["name"])
    seen.update(usage)  # a resumed session repeats earlier messages in a new file
    rows: list[list[Any]] = []
    for model in sorted({model for model, _ in usage.values()}):
        sums = [sum(c) for c in zip(*(c for m, c in usage.values() if m == model), strict=True)]
        if not any(sums):
            continue
        calls = Counter(name for m, name in tools.values() if m == model)
        ranked = sorted(calls.items(), key=lambda call: (-call[1], call[0]))
        text = ", ".join(f"{name} {n}" for name, n in ranked)
        rows.append([run_id, title, path.stem, model, *sums, sum(sums), text or "-"])
    return rows


def table(columns: str, rows: list[list[Any]]) -> list[str]:
    head = columns.split(",")
    body = ["| " + " | ".join(cell(str(v)) for v in row) + " |" for row in rows]
    return ["| " + " | ".join(head) + " |", "|" + "---|" * len(head), *body]


def session_rows(projects: Path, root: Path) -> list[list[Any]]:
    seen: set[str] = set()
    return [row for path in transcripts(projects, root) for row in read_session(path, seen)]


# A later run that redoes a ticket: <id>-fix, <id>-fix2, <id>-resume, testfix-<id>.
REWORK = re.compile(r"^testfix-(?P<a>.+)$|^(?P<b>.+?)-(?:fix\d*|resume)(?:-\d+)?$")


def ticket_of(run_id: str) -> tuple[str, bool]:
    """The ticket id without date prefix, and whether this run is a rework of it."""
    short = re.sub(r"^sdde-\d{4}-\d\d-\d\d-", "", run_id)
    found = REWORK.match(short)
    return (found["a"] or found["b"], True) if found else (short, False)


def first_pass(run: Run, reworked: set[str]) -> bool | None:
    """None for a rework run, which is not a first attempt."""
    recorded = run.get("first_pass")
    if isinstance(recorded, bool):
        return recorded
    ticket, rework = ticket_of(str(run.get("run_id", "")))
    if rework:
        return None
    return recorded_status(run) == "success" and ticket not in reworked


def model_of(run: Run) -> str:
    name = str(run.get("model") or "-")
    family = re.search("sonnet|opus|haiku|fable", name, re.I)
    return family[0].lower() if family else name


def render_runs(projects: Path, root: Path, logs: list[Path]) -> str:
    """Every logged run, then totals and first-pass rate per model."""
    runs = [(log.parent.name, run) for log in logs for run in load(log)[0]]
    ids = Counter(str(run.get("run_id")) for _, run in runs)
    reworked = {ticket for ticket, rework in map(ticket_of, ids) if rework}
    tokens: dict[str, list[int]] = {}
    for row in session_rows(projects, root):
        have = tokens.get(row[0], [0] * len(USAGE))
        tokens[row[0]] = [a + b for a, b in zip(have, row[4:8], strict=True)]

    body: list[list[Any]] = []
    models: dict[str, list[tuple[int | None, list[int] | None, bool | None]]] = {}
    for day, run in runs:
        run_id = str(run.get("run_id") or "-")
        # A run_id on several log rows cannot be split between them, so none gets tokens.
        counts = tokens.get(run_id) if run_id != "-" and ids[run_id] == 1 else None
        used, limit = whole(run.get("steps_used")), step_limit(run)
        passed = first_pass(run, reworked)
        models.setdefault(model_of(run), []).append((used, counts, passed))
        pair = ["-" if v is None else str(v) for v in (used, limit)]
        steps = "-" if pair == ["-", "-"] else "/".join(pair)
        mark = {True: "yes", False: "no", None: "-"}[passed]
        who = [day, run_id, run.get("agent") or "-", model_of(run), recorded_status(run)]
        body.append([*who, steps, *(counts or ["-"] * len(USAGE)), mark])

    totals: list[list[Any]] = []
    for model, own in sorted(models.items()):
        marks = [passed for *_, passed in own if passed is not None]
        rate = f"{sum(marks)}/{len(marks)} ({sum(marks) / len(marks):.0%})" if marks else "-"
        sums = [total_of([c[i] if c else None for _, c, _ in own]) for i in range(len(USAGE))]
        totals.append([model, len(own), total_of([used for used, *_ in own]), *sums, rate])

    columns = "input,output,cache read,cache write"
    lines = [
        "## Runs",
        "",
        "Tokens come from transcripts matched on run_id; '-' means no unambiguous match.",
        "First pass: the recorded first_pass value, else status success with no later -fix, "
        "-resume or testfix- run of the same id. Rework runs are not counted.",
        "",
        *table(f"day,run_id,agent,model,status,steps/budget,{columns},first pass", body),
        "",
        "## Per model",
        "",
        "(n/m) marks a total that only n of m runs reported.",
        "",
        *table(f"model,runs,steps,{columns},first-pass rate", totals),
    ]
    return "\n".join(lines) + "\n"


def render_sessions(projects: Path, root: Path, logs: list[Path]) -> str:
    rows = session_rows(projects, root)
    rows.sort(key=lambda row: -row[8])
    totals = [sum(row[i] for row in rows) for i in range(4, 8)]
    other = [
        [run.get("run_id", "-"), run.get("agent", "-"), run["model"], "tokens not available"]
        for log in logs
        for run in load(log)[0]
        if run.get("model")
        and not re.search("claude|sonnet|opus|haiku|fable", str(run["model"]), re.I)
    ]
    columns = "run_id,title,session,model,input,output,cache read,cache write,total,tool calls"
    lines = [
        "## Claude sessions",
        "",
        "Cost not computed: no committed price table. Sorted by total tokens.",
        "",
        *table(columns, rows),
        "",
        f"Sessions: {len({row[2] for row in rows})}. Input {totals[0]}, output {totals[1]}, "
        f"cache read {totals[2]}, cache write {totals[3]}.",
        "",
        "## Non-Claude runs",
        "",
        *table("run_id,agent,model,tokens", other),
    ]
    return "\n".join(lines) + "\n"
