"""D6 run records, silent runs, lineage and alerts: a real run of DuckDB in process on our seed.

`uv run python scripts/capture_observability.py`. No Docker, no randomness, no wall clock.
Writes data/pipeline-observability-lineage/{incident,edge-cases}.json.
"""

import json
from datetime import date, datetime
from pathlib import Path
from typing import Any

import duckdb

from sdde import observability as o

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "pipeline-observability-lineage"
Row = dict[str, Any]
Db = duckdb.DuckDBPyConnection
ERROR = "column fare_cents not found"


def dump(value: Any) -> str:
    def text(item: object) -> str:
        assert isinstance(item, date)
        return item.isoformat()

    return json.dumps(value, indent=1, default=text) + "\n"


def at(hour: int, minute: int = 0) -> datetime:
    """A time on 2026-11-29, the day after the data day."""
    return datetime(2026, 11, 29, hour, minute)


def attempt(con: Db, number: int, started: datetime) -> str:
    run_id = f"run-10{number}"
    o.start(con, run_id, o.CLEAN, o.DAY, number, started)
    return run_id


def failed_once() -> tuple[Db, str]:
    con = o.connect()
    run_id = attempt(con, 1, at(2))
    o.finish(con, run_id, "failed", at(2, 10), error=ERROR)
    return con, run_id


def alert_pass(con: Db, now: datetime) -> int:
    """One cycle of the one alert job: open, close, send."""
    o.open_alerts(con, now)
    o.close_alerts(con, now)
    return o.send(con, now)


def incident() -> list[Row]:
    con = o.connect()
    steps: list[Row] = []

    def step(name: str, when: datetime, **seen: Any) -> None:
        steps.append({"step": name, "at": when} | seen)

    first = attempt(con, 1, at(2))
    step("started", at(2), run=o.one_run(con, first))
    o.finish(con, first, "failed", at(2, 10), error=ERROR)
    step("failed", at(2, 10), run=o.one_run(con, first))
    sent = alert_pass(con, at(2, 11))
    step("first_pass", at(2, 11), sent=sent, alerts=o.alerts(con))
    step(
        "downstream",
        at(7),
        datasets=o.downstream(con, "rides_clean"),
        silent=o.silent(con, at(7)),
    )
    sent = alert_pass(con, at(7, 1))
    step("second_pass", at(7, 1), sent=sent, alerts=o.alerts(con))
    second = attempt(con, 2, at(7, 5))
    o.finish(con, second, "success", at(7, 20), 1000)
    step("retried", at(7, 20), run=o.one_run(con, second))
    sent = alert_pass(con, at(7, 21))
    step("closed", at(7, 21), sent=sent, alerts=o.alerts(con))
    return steps


def crash() -> Row:
    """Three workers still `running`, last heard 25, 10 and 5 minutes before 02:40."""
    con = o.connect()
    for number, (job, minute) in enumerate(
        ((o.CLEAN, 15), ("build_revenue", 30), ("build_station_usage", 35)), start=1
    ):
        o.start(con, f"run-10{number}", job, o.DAY, 1, at(2), heartbeat_at=at(2, minute))
    running = o.rows(con, "SELECT count(*) AS n FROM runs WHERE status = 'running'")[0]["n"]
    return {"as_of": at(2, 40), "running_rows": running, "silent": o.silent(con, at(2, 40))}


def two_alerter_passes() -> Row:
    con, _ = failed_once()
    alert_pass(con, at(2, 11))
    first = o.alerts(con)
    alert_pass(con, at(2, 16))
    return {"after_first": first, "after_second": o.alerts(con)}


def retried_and_closed() -> Db:
    """Attempt 1 fails and is alerted; attempt 2 succeeds and the alert closes."""
    con, _ = failed_once()
    alert_pass(con, at(2, 11))
    second = attempt(con, 2, at(2, 15))
    o.finish(con, second, "success", at(2, 30), 1000)
    o.close_alerts(con, at(2, 31))
    return con


def retry_then_success() -> Row:
    con = retried_and_closed()
    after_close = o.alerts(con)
    o.open_alerts(con, at(2, 36))
    after_open = o.alerts(con)

    quick, _ = failed_once()
    second = attempt(quick, 2, at(2, 15))
    o.finish(quick, second, "success", at(2, 30), 1000)
    o.open_alerts(quick, at(2, 31))
    return {
        "after_close": after_close,
        "after_second_open": after_open,
        "succeeded_before_first_open": o.alerts(quick),
    }


def reopen() -> Row:
    con = retried_and_closed()
    third = attempt(con, 3, at(3))
    o.finish(con, third, "failed", at(3, 10), error=ERROR)
    o.open_alerts(con, at(3, 11))
    return {"alerts": o.alerts(con)}


def old_attempt_reports_late() -> Row:
    con = o.connect()
    first = attempt(con, 1, at(2))  # goes silent, thought dead
    second = attempt(con, 2, at(2, 30))
    o.finish(con, second, "failed", at(2, 40), error=ERROR)
    alert_pass(con, at(2, 41))
    changed = o.finish(con, first, "success", at(2, 50), 1000)
    o.close_alerts(con, at(2, 51))
    return {"old_rows_changed": changed, "alerts": o.alerts(con)}


def finish_twice() -> Row:
    con = o.connect()
    run_id = attempt(con, 1, at(2))
    first = o.finish(con, run_id, "success", at(2, 10), 1000)
    second = o.finish(con, run_id, "failed", at(2, 20), error=ERROR)
    return {"first_changed": first, "second_changed": second, "run": o.one_run(con, run_id)}


def cycle() -> Row:
    con = o.connect()
    # build_rides_clean also reads the dashboard built from its own output
    con.execute("INSERT INTO run_inputs VALUES ('run-001', 'revenue_dashboard')")
    return {"datasets": o.downstream(con, "rides_clean")}


def capture() -> dict[str, Row]:
    version = duckdb.connect().execute("SELECT version()").fetchone()
    assert version is not None
    head = {"kind": "duckdb run", "engine": f"DuckDB {version[0]}"}
    cases = {
        "crash": crash(),
        "two_alerter_passes": two_alerter_passes(),
        "retry_then_success": retry_then_success(),
        "reopen": reopen(),
        "old_attempt_reports_late": old_attempt_reports_late(),
        "finish_twice": finish_twice(),
        "cycle": cycle(),
        "unknown_dataset": {"dataset": "weather", "datasets": o.downstream(o.connect(), "weather")},
    }
    out = {
        "incident.json": head | {"steps": incident()},
        "edge-cases.json": head | {"cases": cases},
    }
    return json.loads(dump(out))  # the same plain values a reader of the files gets


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, value in capture().items():
        (OUT / name).write_text(dump(value), encoding="utf-8", newline="\n")
        print(f"wrote {(OUT / name).relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
