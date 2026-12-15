"""Usage left per provider, and which model to give a task to.

python scripts/model_usage.py                      usage left, reset times, delegated runs
python scripts/model_usage.py pick <task>          model to use (table: playbook/routing.md)
python scripts/model_usage.py log <task> <model> <status>
python scripts/model_usage.py set <provider> <percent left> [--resets YYYY-MM-DD]
python scripts/model_usage.py wait <percent>      returns when Claude's weekly allowance is that low

Automatic figures come from the usageLimits block of T3's provider status cache. Nothing else
in those files is used, and no credential file or provider API is touched.
"""

import argparse
import json
import re
import time
from collections import Counter
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import TypedDict

ROOT = Path(__file__).resolve().parents[1]
TABLE = ROOT / "playbook" / "routing.md"
STATE = ROOT / "ledger" / "model-usage.json"
T3 = Path.home() / ".t3"

# window id, percent left, reset time
Window = tuple[str, float, str | None]
# task -> [[models of equal rank], [next fallback], ...]
Table = dict[str, list[list[str]]]


class Manual(TypedDict):
    left: float
    resets: str | None
    at: str


class Run(TypedDict):
    task: str
    model: str
    status: str
    at: str


class State(TypedDict):
    manual: dict[str, Manual]
    runs: list[Run]


class Figure(TypedDict):
    """One source's usage windows and when it was read."""

    at: datetime
    windows: list[Window]
    source: str


class Reading(TypedDict):
    left: float
    tightest: Window
    windows: list[Window]
    source: str
    age: int
    stale: bool


# pool -> (provider for `set`, T3 cache file, which window ids count)
POOLS: dict[str, tuple[str, str, Callable[[str], bool]]] = {
    "claude": ("claude", "claudeAgent", lambda w: not w.endswith("_fable")),
    "claude fable": ("claude", "claudeAgent", lambda w: True),
    "codex": ("codex", "codex", lambda w: True),
    # Antigravity also has a "3p" pool for the Claude and GPT models it hosts; we do not use those.
    "antigravity gemini": ("antigravity", "antigravity", lambda w: w.startswith("gemini")),
}
PROVIDERS = sorted({p[0] for p in POOLS.values()})
STALE_MIN, LOW, EXHAUSTED = 60, 20, 5  # minutes, percent left, percent left


def pool_of(model: str) -> str:
    if "fable" in model:
        return "claude fable"
    return {"claude": "claude", "gpt": "codex", "gemini": "antigravity gemini"}[model.split("-")[0]]


def when(text: str) -> datetime:
    t = datetime.fromisoformat(text)
    return t if t.tzinfo else t.replace(tzinfo=UTC)


def read_table(path: Path) -> Table:
    """{task: [[models of equal rank], [next fallback], ...]} from the table under "## Table"."""
    table: Table = {}
    section = Path(path).read_text(encoding="utf-8").split("\n## Table\n")[1].split("\n## ")[0]
    for row in section.splitlines():
        m = re.match(r"\|\s*([a-z][a-z-]+)\s*\|([^|]+)\|", row)
        if m and m[1] != "task":
            table[m[1]] = [[x.strip() for x in g.split("=")] for g in m[2].split(",")]
    return table


def load_state(path: Path) -> State:
    if not path.exists():
        return {"manual": {}, "runs": []}
    return json.loads(path.read_text(encoding="utf-8"))


def save_state(path: Path, state: State) -> None:
    # shortcut: no lock, simultaneous writes keep only one; add a lock if leads log in parallel.
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=1), encoding="utf-8")
    tmp.replace(path)


def from_cache(t3: Path, pool: str) -> Figure | None:
    _, name, counts = POOLS[pool]
    try:
        usage = json.loads((t3 / "caches" / f"{name}.json").read_text(encoding="utf-8"))
        usage = usage["usageLimits"]
        windows: list[Window] = [
            (w["id"], 100 - float(w["usedPercent"]), w.get("resetsAt"))
            for w in usage["windows"]
            if counts(w["id"])
        ]
        return {"at": when(usage["checkedAt"]), "windows": windows, "source": "T3 cache"}
    except (OSError, ValueError, KeyError, TypeError):
        return None


def reading(t3: Path, state: State, pool: str, now: datetime) -> Reading | None:
    """The newest figure still in force, or None for unknown."""
    entered = state["manual"].get(POOLS[pool][0])
    manual: Figure | None = None
    if entered:
        manual = {
            "at": when(entered["at"]),
            "windows": [("manual", entered["left"], entered["resets"])],
            "source": "manual",
        }
    found = [r for r in (from_cache(t3, pool), manual) if r]
    for r in sorted(found, key=lambda r: r["at"], reverse=True):
        # A window whose reset time has passed no longer says anything about now.
        live = [w for w in r["windows"] if not w[2] or when(w[2]) > now]
        if live:
            age = int((now - r["at"]).total_seconds() // 60)
            return {
                "left": min(w[1] for w in live),
                "tightest": min(live, key=lambda w: w[1]),
                "windows": live,
                "source": r["source"],
                "age": age,
                "stale": age > STALE_MIN or len(live) < len(r["windows"]),
            }
    return None


def pick(
    task: str, table: Table, readings: dict[str, Reading | None], runs: list[Run]
) -> tuple[str, str] | None:
    """(model, note) or None. Healthy or unknown providers first, then low ones."""
    in_task = Counter(r["model"] for r in runs if r["task"] == task)
    overall = Counter(r["model"] for r in runs)
    ordered = [
        model
        for group in table[task]
        for model in sorted(group, key=lambda m: (in_task[m], overall[m]))
    ]
    for floor in (LOW, EXHAUSTED):
        for model in ordered:
            r = readings[pool_of(model)]
            if r is None:
                return model, "usage unknown"
            if r["left"] >= floor:
                note = f"{r['left']:.0f}% left" + (", STALE figure" if r["stale"] else "")
                return model, note + (", provider is low" if r["left"] < LOW else "")
    return None


def show(readings: dict[str, Reading | None], runs: list[Run]) -> None:
    for pool, r in readings.items():
        if r is None:
            print(f"{pool:<20}unknown (enter it: set {POOLS[pool][0]} <percent left>)")
            continue
        name, _, resets = r["tightest"]
        reset_text = f"{when(resets):%Y-%m-%d %H:%M} UTC" if resets else "unknown"
        every = ", ".join(f"{w[0]} {w[1]:.0f}%" for w in r["windows"])
        stale = " STALE" if r["stale"] else ""
        print(
            f"{pool:<20}{r['left']:.0f}% left ({name}), resets {reset_text}; "
            f"{r['source']}, {r['age']} min old{stale}; windows: {every}"
        )
    print("\ndelegated runs logged:")
    counts = Counter((r["task"], r["model"]) for r in runs)
    for (task, model), n in sorted(counts.items()):
        print(f"  {task:<16}{model:<22}{n}")
    if not counts:
        print("  none")


def weekly_left(t3: Path, state: State, now: datetime) -> float | None:
    """Percent left in Claude's weekly window, or None for unknown."""
    # Both sources, newest first: a newer cache that holds only the five-hour window must not
    # hide a weekly figure.
    manual = state["manual"].get("claude")
    found: list[tuple[datetime, float, str | None]] = []
    if manual:
        found.append((when(manual["at"]), manual["left"], manual["resets"]))
    cache = from_cache(t3, "claude")
    if cache:
        found += [
            (cache["at"], left, resets)
            for wid, left, resets in cache["windows"]
            if wid == "seven_day"
        ]
    live = [f for f in found if not f[2] or when(f[2]) > now]
    return max(live, key=lambda f: f[0])[1] if live else None


def percent(text: str) -> float:
    value = float(text)
    if not 0 <= value <= 100:
        raise argparse.ArgumentTypeError("percent left must be 0 to 100")
    return value


def date_text(text: str) -> str:
    when(text)
    return text


def main(argv: list[str] | None = None, now: datetime | None = None) -> int:
    now = now or datetime.now(UTC)
    # __doc__ is None under python -OO.
    ap = argparse.ArgumentParser(description=(__doc__ or "").partition("\n")[0])
    ap.add_argument("--t3", type=Path, default=T3)
    ap.add_argument("--state", type=Path, default=STATE)
    ap.add_argument("--table", type=Path, default=TABLE)
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("status")
    sub.add_parser("pick").add_argument("task")
    log = sub.add_parser("log")
    for name in ("task", "model", "status"):
        log.add_argument(name)
    manual = sub.add_parser("set")
    manual.add_argument("provider", choices=PROVIDERS)
    manual.add_argument("left", type=percent, help="percent LEFT, not used")
    manual.add_argument("--resets", type=date_text)
    floor = sub.add_parser(
        "wait", help="block until Claude's weekly percent left is at or below this"
    )
    floor.add_argument("left", type=percent)
    args = ap.parse_args(argv)

    state = load_state(args.state)
    if args.cmd == "wait":

        def reading_now() -> float | None:
            return weekly_left(args.t3, load_state(args.state), datetime.now(UTC))

        while (left := reading_now()) is not None and left > args.left:
            time.sleep(300)
        # No usable figure ends the wait too, so missing data never reads as a healthy allowance.
        if left is None:
            print("Claude weekly allowance unknown: read `status`")
            return 1
        print(f"Claude weekly allowance at {left:.0f}% left")
        return 0
    if args.cmd == "set":
        state["manual"][args.provider] = {
            "left": args.left,
            "resets": args.resets,
            "at": now.isoformat(),
        }
        save_state(args.state, state)
        print(f"saved: {args.provider} {args.left:.0f}% left")
        return 0

    table = read_table(args.table)
    if args.cmd in ("pick", "log") and args.task not in table:
        ap.error(f"unknown task {args.task!r}; tasks: {', '.join(table)}")
    if args.cmd == "log":
        known = {m for groups in table.values() for g in groups for m in g}
        if args.model not in known:
            ap.error(f"model {args.model!r} is not in the table: {', '.join(sorted(known))}")
        state["runs"].append(
            {"task": args.task, "model": args.model, "status": args.status, "at": now.isoformat()}
        )
        save_state(args.state, state)
        print(f"logged: {args.task} {args.model} {args.status}")
        return 0

    readings = {pool: reading(args.t3, state, pool, now) for pool in POOLS}
    if args.cmd == "pick":
        chosen = pick(args.task, table, readings, state["runs"])
        if not chosen:
            print(f"no model has usage left for {args.task}; wait for a reset or ask the user")
            return 1
        print(f"{chosen[0]}  ({chosen[1]})")
        return 0
    show(readings, state["runs"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
