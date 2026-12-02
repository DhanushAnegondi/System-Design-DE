"""P06 late data into closed partitions: PyIceberg with a local SQLite catalog. No Docker.

Run as `uv run python scripts/capture_patterns.py p06` (add `--mutate` to take the days to
recompute from the newly appended rows and write results/batch5/mutant-p06.json).
Writes data/patterns/p06/captured/capture.json; tables are rebuilt under .cache/p06.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

import json
import shutil
from collections import Counter
from contextlib import suppress
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pyiceberg
from pyiceberg.catalog.sql import SqlCatalog

from sdde import latedata as ld
from sdde.capture.iceberg import open_catalog

ROOT = Path(__file__).resolve().parents[1]
WAREHOUSE = ROOT / ".cache" / "p06"
OUT = ROOT / "data" / "patterns" / "p06" / "captured" / "capture.json"
D1, D2, D3 = date(2026, 7, 1), date(2026, 7, 2), date(2026, 7, 3)
Row = ld.Row


def reading(reading_id: str, sensor: str, day: date, temp: float) -> Row:
    return {"reading_id": reading_id, "sensor_id": sensor, "event_day": day, "temp": temp}


B1 = [reading("r1", "S1", D1, 3.0), reading("r2", "S2", D1, 4.0)]
B2 = [reading("r3", "S1", D2, 3.5), reading("r4", "S2", D2, 4.5)]
B3 = [
    reading("r5", "S1", D3, 3.0),
    reading("r6", "S3", D1, 9.0),
    reading("r2", "S2", D1, 4.0),
    reading("r7", "S3", D2, 5.0),
]
B4 = [reading("r8", "S2", D1, 10.0)]
BATCHES = [("B1", D1, B1), ("B2", D2, B2), ("B3", D3, B3)]


def daily(rule: ld.Rule) -> list[list[Any]]:
    return sorted(
        [r["event_day"].isoformat(), r["readings"], r["max_temp"]] for r in ld.rows_of(rule.daily)
    )


def revisions(rule: ld.Rule) -> list[list[Any]]:
    return sorted(
        [r["event_day"].isoformat(), r["revision"], r["readings"], r["max_temp"]]
        for r in ld.rows_of(rule.daily)
    )


def raw_per_day(rule: ld.Rule) -> dict[str, int]:
    return dict(sorted(Counter(r["event_day"].isoformat() for r in ld.rows_of(rule.raw)).items()))


def state(rule: ld.Rule) -> dict[str, Any]:
    out: dict[str, Any] = {"raw_per_day": raw_per_day(rule)}
    return out | (
        {"revisions": revisions(rule)} if rule.name == "revision" else {"daily": daily(rule)}
    )


def files_by_day(rule: ld.Rule) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for task in rule.daily.refresh().scan().plan_files():
        day = task.file.file_path.split("event_day=")[1].split("/")[0]
        out.setdefault(day, []).append(task.file.file_path.rsplit("/", 1)[-1])
    return dict(sorted(out.items()))


class Lab:
    def __init__(self, catalog: SqlCatalog, days_from: str):
        self.catalog, self.days_from, self.made = catalog, days_from, 0

    def rule(self, kind: str, batches: int = 0, days_from: str | None = None) -> ld.Rule:
        """A fresh set of tables for one rule, with the first `batches` batches loaded."""
        self.made += 1
        out = ld.Rule(self.catalog, f"{kind}_{self.made}", days_from=days_from or self.days_from)
        for batch in BATCHES[:batches]:
            out.run(*batch)
        return out


def three_batches(lab: Lab, kind: str) -> tuple[ld.Rule, list[dict[str, Any]]]:
    rule = lab.rule(kind)
    steps: list[dict[str, Any]] = []
    for name, run_day, rows in BATCHES:
        done = rule.run(name, run_day, rows)
        steps.append({"batch": name, "run_day": run_day.isoformat()} | done | state(rule))
    return rule, steps


def rejected(rule: ld.Rule, batch: str, rows: list[Row]) -> dict[str, Any]:
    before = state(rule)
    try:
        rule.run(batch, D3, rows)
        error = None
    except ld.Rejected as exc:
        error = str(exc)
    return {"sent": plain(rows), "error": error, "before": before, "after": state(rule)}


def plain(rows: list[Row]) -> list[list[Any]]:
    return [[r["reading_id"], r["sensor_id"], r["event_day"].isoformat(), r["temp"]] for r in rows]


def crash(lab: Lab, days_from: str) -> dict[str, Any]:
    rule = lab.rule("reopen", 2, days_from)
    with suppress(ld.Crash):
        rule.run("B3", D3, B3, crash=True)
    after = state(rule)
    done = rule.run("B3", D3, B3)
    return {"after_crash": after, "retry": done | state(rule)}


def estimate() -> dict[str, int]:
    """Assumed: 10,000 sensors, one reading a minute. Rows read, not time or cost."""
    per_day = 10_000 * 1_440
    return {
        "readings_per_day": per_day,
        "rows_for_30_old_days": 30 * per_day,
        "three_full_days_hourly": 3 * per_day * 24,
        "three_and_a_half_days_hourly": 7 * per_day * 24 // 2,
    }


def capture(catalog: SqlCatalog, days_from: str) -> dict[str, Any]:
    lab = Lab(catalog, days_from)
    rules: dict[str, Any] = {}
    made: dict[str, ld.Rule] = {}
    for kind in ld.RULES:
        made[kind], steps = three_batches(lab, kind)
        rules[kind] = {"batches": steps}
    rules["drop"]["set_aside"] = made["drop"].set_aside

    snap = lab.rule("reopen", 2)
    current = snap.daily.refresh().current_snapshot()
    assert current
    snap.run(*BATCHES[2])
    old = snap.daily.refresh().scan(snapshot_id=current.snapshot_id).to_arrow().to_pylist()

    reopen, revision = made["reopen"], made["revision"]
    again = reopen.run("B3 again", D3, B3)
    revision.run("B3 again", D3, B3)
    resend: dict[str, Any] = {
        "b3_again": again | state(reopen),
        "b3_again_revision": state(revision),
    }
    resend["b1_after_b3"] = reopen.run("B1 again", D1, B1) | state(reopen)
    changed = [B3[0], B3[1], reading("r2", "S2", D1, 4.4), B3[3]]
    resend["changed_content"] = rejected(lab.rule("reopen", 2), "B3", changed)
    twice = [reading("r9", "S1", D3, 1.0), reading("r9", "S1", D3, 2.0)]
    resend["conflict_inside_batch"] = rejected(lab.rule("reopen", 2), "B5", twice)

    files = files_by_day(reopen)
    reopen.run("B4", D3, B4)
    b4 = {
        "sent": plain(B4),
        "reopen": state(reopen) | {"files_before": files, "files_after": files_by_day(reopen)},
    }
    revision.run("B4", D3, B4)
    b4["revision"] = state(revision)

    between = lab.rule("reopen", 2)
    with suppress(ld.Crash):  # what a reader sees between the two commits
        between.run("B3", D3, B3, crash=True)

    empty = lab.rule("lookback")
    empty.run("B1", D1, B1)
    before = daily(empty)
    empty.publish({date(2026, 6, 30)})

    return {
        "versions": {"pyiceberg": pyiceberg.__version__},
        "batches": {name: plain(rows) for name, _, rows in BATCHES},
        "rules": rules,
        "snapshot_after_b2": {
            "snapshot_id": current.snapshot_id,
            "scanned_after_b3": sorted(
                [r["event_day"].isoformat(), r["readings"], r["max_temp"]] for r in old
            ),
        },
        "resend": resend,
        "b4": b4,
        "between_commits": state(between),
        "crash": {
            "days_from_input": crash(lab, days_from),
            "days_from_appended": crash(lab, "appended"),
        },
        "empty_recompute": {"before": before, "after": daily(empty)},
        "estimate": estimate(),
    }


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "batch5" / "mutant-p06.json" if mutate else OUT
    shutil.rmtree(WAREHOUSE, ignore_errors=True)
    with open_catalog(WAREHOUSE) as catalog:
        result = capture(catalog, "appended" if mutate else "input")
    head = {"captured_at": datetime.now(UTC).isoformat(timespec="seconds")}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(head | result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} (PyIceberg {pyiceberg.__version__})")
    return 0
