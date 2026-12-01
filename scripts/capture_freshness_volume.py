"""D5 freshness, volume and anomaly checks: a real run of DuckDB in process on our seed.

`uv run python scripts/capture_freshness_volume.py`. No Docker, no randomness, no wall clock.
Writes data/freshness-volume-anomaly-checks/{week,edge-cases}.json.
"""

import json
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any

import duckdb

from sdde import freshness as f

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "freshness-volume-anomaly-checks"
Row = dict[str, Any]
AS_OF = datetime(2026, 11, 29, 4, 0)
MON, TUE, WED, THU, SAT = (date(2026, 11, n) for n in (23, 24, 25, 26, 28))
WEEK = {"feed": f.FEED, "first_day": MON, "last_day": SAT, "as_of": AS_OF}


def dump(value: Any) -> str:
    def text(item: object) -> str:
        assert isinstance(item, date)
        return item.isoformat()

    return json.dumps(value, indent=1, default=text) + "\n"


def base(week: list[f.Row] | None = None) -> duckdb.DuckDBPyConnection:
    """The seed: history, the judged week, and an expectation for every day (Wednesday too)."""
    con = f.connect()
    f.seed(con, f.history() + (f.judged_week() if week is None else week))
    for n in range(6):
        f.expect(con, MON + timedelta(days=n))
    return con


def without(day: date) -> list[f.Row]:
    return [r for r in f.judged_week() if r["data_day"] != day]


def captured_sql(con: duckdb.DuckDBPyConnection, name: str, params: dict[str, Any]) -> Row:
    sql = (f.SQL / f"{name}.sql").read_text("utf-8")
    return {"sql": sql, "rows": f.query(con, name, params)}


def week() -> Row:
    con = base()
    trailing = {"feed": f.FEED, "data_day": SAT, "as_of": AS_OF}
    return {
        "as_of": AS_OF,
        "expected": f.rows(con, "SELECT * FROM expected_loads WHERE data_day >= ?", [MON]),
        "runs": f.rows(con, "SELECT * FROM load_runs WHERE data_day >= ?", [MON]),
        "days": [f.judge(con, MON + timedelta(days=n), AS_OF) for n in range(6)],
        "naive_run_query": captured_sql(con, "naive_run_query", WEEK),
        "fixed_floor": captured_sql(con, "fixed_floor", WEEK),
        "trailing_mean": captured_sql(con, "trailing_mean", trailing),
    }


def case(con: duckdb.DuckDBPyConnection, day: date, as_of: datetime = AS_OF) -> Row:
    return {"as_of": as_of, "judged": f.judge(con, day, as_of)}


def no_expectation() -> Row:
    con, day = base(), date(2026, 11, 29)
    rows = f.query(con, "arrival", {"feed": f.FEED, "data_day": day, "as_of": AS_OF})
    try:
        f.judge(con, day, AS_OF)
        error = None
    except f.NotExpected as raised:
        error = type(raised).__name__
    return {"data_day": day, "arrival_rows": len(rows), "error": error}


def running_only() -> Row:
    con = base()
    f.add(con, [f.run(WED, None, status="running")])
    return case(con, WED)


def new_feed() -> Row:
    con = f.connect()
    saturdays = [SAT - timedelta(weeks=n) for n in (3, 2, 1, 0)]
    f.seed(con, [f.run(day, 400, feed="scooters") for day in saturdays])
    return {"as_of": AS_OF, "judged": f.judge(con, SAT, AS_OF, "scooters")}


def stale_file() -> Row:
    replayed = f.run(SAT, 400, newest_event_at=datetime(2026, 11, 27, 23, 50))
    con = base(without(SAT) + [replayed])
    return case(con, SAT) | {"normal_day": f.judge(con, THU, AS_OF)}


def zero_row_retry() -> Row:
    con = base()
    f.add(con, [f.run(TUE, 0, attempt=2, finished_at=datetime(2026, 11, 25, 5, 0))])
    plain = con.execute(
        "SELECT date_diff('minute', arg_max(newest_event_at, attempt), "
        "($data_day::DATE + 1)::TIMESTAMP) FROM load_runs WHERE feed = $feed "
        "AND data_day = $data_day AND status = 'success' AND finished_at <= $as_of",
        {"feed": f.FEED, "data_day": TUE, "as_of": AS_OF},
    ).fetchone()
    assert plain is not None
    return case(con, TUE) | {"plain_arg_max_minutes": plain[0]}


def correction() -> Row:
    con = base()
    before = f.judge(con, TUE, AS_OF)
    f.add(con, [f.run(TUE, 1000, attempt=2, finished_at=datetime(2026, 11, 25, 9, 0))])
    return {"as_of": AS_OF, "before": before, "after": f.judge(con, TUE, AS_OF)}


def older_finishes_last() -> Row:
    """Attempt 2 succeeds at 05:00 on 11-25; attempt 1 reports 610 an hour later."""
    con = base(without(TUE))
    f.add(con, [f.run(TUE, 1000, attempt=2, finished_at=datetime(2026, 11, 25, 5, 0))])
    only = f.judge(con, TUE, AS_OF)
    f.add(con, [f.run(TUE, 610, finished_at=datetime(2026, 11, 25, 6, 0))])
    return {"only_attempt_2": only, "both": f.judge(con, TUE, AS_OF)}


def missing_then_late() -> Row:
    con = base()
    f.add(con, [f.run(WED, 1000, finished_at=datetime(2026, 11, 29, 6, 0))])
    return {
        "at_07_00": f.judge(con, WED, datetime(2026, 11, 29, 7, 0)),
        "at_04_00": f.judge(con, WED, AS_OF),
    }


def success_without_count() -> Row:
    con = base()
    before = f.rows(con, "SELECT count(*) AS n FROM load_runs", [])[0]["n"]
    try:
        f.add(con, [f.run(WED, None)])
        error = None
    except duckdb.ConstraintException as raised:
        error = type(raised).__name__
    after = f.rows(con, "SELECT count(*) AS n FROM load_runs", [])[0]["n"]
    return {"error": error, "rows_added": after - before}


def lasting_drop() -> Row:
    """11-24 at 700 instead of 610, and the next four Tuesdays at 700 too."""
    tuesdays = [TUE + timedelta(weeks=n) for n in range(5)]
    con = base(without(TUE))
    f.seed(con, [f.run(day, 700) for day in tuesdays])
    judged: list[Row] = []
    for day in tuesdays:
        as_of = datetime.combine(day + timedelta(days=2), time(4, 0))
        result = f.judge(con, day, as_of)
        judged.append(result | {"as_of": as_of, "limit": round(0.8 * result["usual"])})
    return {"tuesdays": judged}


def double_load() -> Row:
    con = base()
    f.add(con, [f.run(THU, 2000, attempt=2, finished_at=datetime(2026, 11, 27, 8, 0))])
    return case(con, THU)


def capture() -> dict[str, Row]:
    version = duckdb.connect().execute("SELECT version()").fetchone()
    assert version is not None
    head = {"kind": "duckdb run", "engine": f"DuckDB {version[0]}"}
    cases = {
        "before_due": case(base(without(SAT)), SAT, datetime(2026, 11, 29, 2, 30)),
        "no_expectation": no_expectation(),
        "running_only": running_only(),
        "new_feed": new_feed(),
        "stale_file": stale_file(),
        "zero_row_retry": zero_row_retry(),
        "correction": correction(),
        "older_finishes_last": older_finishes_last(),
        "missing_then_late": missing_then_late(),
        "success_without_count": success_without_count(),
        "lasting_drop": lasting_drop(),
        "double_load": double_load(),
    }
    out = {"week.json": head | week(), "edge-cases.json": head | {"cases": cases}}
    return json.loads(dump(out))  # the same plain values a reader of the files gets


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, value in capture().items():
        (OUT / name).write_text(dump(value), encoding="utf-8", newline="\n")
        print(f"wrote {(OUT / name).relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
