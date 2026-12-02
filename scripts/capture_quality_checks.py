"""D1 quality-dimension checks: a real run of DuckDB in process on our 300-ride seed.

`uv run python scripts/capture_quality_checks.py`. No Docker, no randomness, no wall clock. Writes
data/quality-dimension-checks/{checks,edge-cases}.json.
"""

import contextlib
import json
from datetime import date, datetime
from pathlib import Path
from typing import Any

import duckdb

from sdde import quality

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "quality-dimension-checks"
Row = dict[str, Any]
LATER = datetime(2026, 12, 1, 2, 0)  # revision 2 is loaded two days after revision 1


def dump(value: Any) -> str:
    def text(item: object) -> str:
        assert isinstance(item, date)
        return item.isoformat()

    return json.dumps(value, indent=1, default=text) + "\n"


def batch(
    rows: list[quality.Row], listed: list[str] | None = None
) -> tuple[duckdb.DuckDBPyConnection, str]:
    """A fresh database holding revision 1: its manifest, rows and load record."""
    con = quality.connect()
    ids = [r["ride_id"] for r in quality.rides()] if listed is None else listed
    digest = quality.send_manifest(con, 1, ids)
    quality.load(con, 1, rows, digest, quality.LOADED_AT)
    return con, digest


def stored(con: duckdb.DuckDBPyConnection) -> tuple[int, int]:
    sql = "SELECT (SELECT count(*) FROM rides), (SELECT count(*) FROM loads)"
    row = con.execute(sql).fetchone()
    assert row is not None
    return row[0], row[1]


def judged(con: duckdb.DuckDBPyConnection, revision: int = 1) -> Row:
    results = quality.check(con, revision)
    return {"results": results, "day_state": quality.day_verdict(con)["state"]}


def planted_batch() -> Row:
    con, _ = batch(quality.planted())
    raw = quality.counts(con, 1)
    totals = quality.query(con, "batch_totals", 1)
    queries: Row = {name: {"failing": raw[name]} for name in (*quality.CHECKS[:4], "unlisted")}
    queries["validity"]["naive_not"] = quality.query(con, "naive_validity", 1)["failing"]
    queries["consistency"]["inner_join_rows"] = quality.query(con, "inner_join", 1)["joined"]
    queries["freshness"] = {"age_minutes": raw["age_minutes"]}
    defects = (
        *quality.REPEATED,
        *quality.EMPTY_FARE,
        *quality.NEGATIVE_FARE,
        *quality.UNKNOWN_STATION,
    )
    cursor = con.execute(
        "SELECT ride_id, station_id, started_at, ended_at, fare_cents, status FROM rides "
        "WHERE ride_id IN (SELECT unnest(?)) ORDER BY ride_id",
        [list(defects)],
    )
    assert cursor.description is not None
    names = [column[0] for column in cursor.description]
    found = cursor.fetchall()  # before the next execute: the cursor is the connection
    listed = con.execute("SELECT ride_count FROM manifests").fetchone()
    assert listed is not None
    return {
        "day": quality.DAY,
        "revision": 1,
        "loaded_at": quality.LOADED_AT,
        "newest_ended_at": quality.NEWEST_END,
        "limit_minutes": quality.LIMIT_MINUTES,
        "batch": {"listed": listed[0]} | totals,
        "queries": queries,
        "missing_ids": list(quality.MISSING),
        "planted_rows": [dict(zip(names, row, strict=True)) for row in found],
    } | judged(con)


def empty_batch() -> Row:
    con, _ = batch([])
    raw = quality.counts(con, 1)
    del raw["unlisted"]
    return {
        "stored": stored(con)[0],
        "raw": raw,
        "aggregates": quality.query(con, "aggregates", 1),
    } | judged(con)


def loader_cases() -> Row:
    con, digest = batch(quality.planted())
    other = quality.send_manifest(quality.connect(), 1, [r["ride_id"] for r in quality.rides()[1:]])

    def attempt(action: Any) -> Row:
        before = stored(con)[0]
        outcome = action()
        rows, records = stored(con)
        return {
            "outcome": outcome,
            "rows_before": before,
            "rows_after": rows,
            "load_records": records,
        }

    def again(with_digest: str) -> str:
        return quality.load(con, 1, quality.planted(), with_digest, quality.LOADED_AT)

    def blind() -> str:
        try:
            quality.write(con, 1, quality.planted(), digest, quality.LOADED_AT)
        except duckdb.ConstraintException as error:
            return type(error).__name__
        return "inserted"

    out = {
        "retry_same_manifest": attempt(lambda: again(digest)),
        "retry_different_manifest": attempt(lambda: again(other)),
        "second_insert_without_looking": attempt(blind),
    }
    crashed = quality.connect()
    with contextlib.suppress(RuntimeError):
        quality.write(crashed, 1, quality.planted(), digest, quality.LOADED_AT, crash=True)
    rows, records = stored(crashed)
    return out | {"crash_before_commit": {"rows": rows, "load_records": records}}


def checker_rerun() -> Row:
    con, _ = batch(quality.planted())
    first, second = quality.check(con, 1), quality.check(con, 1)
    kept = con.execute("SELECT count(*) FROM results").fetchone()
    assert kept is not None
    return {"first": first, "second": second, "result_rows_stored": kept[0]}


def corrected_day() -> Row:
    con, first = batch(quality.planted())
    quality.check(con, 1)
    second = quality.send_manifest(con, 2, [r["ride_id"] for r in quality.rides()])
    quality.load(con, 2, quality.rides(), second, LATER)
    two = quality.check(con, 2)
    retry = quality.load(con, 1, quality.planted(), first, quality.LOADED_AT)
    quality.check(con, 1)
    day = quality.day_verdict(con)
    kept = con.execute(
        "SELECT revision, count(*) FROM results GROUP BY revision ORDER BY revision"
    ).fetchall()
    return {
        "retry_of_revision_1": retry,
        "revision_2_age_minutes": two[-1]["age_minutes"],
        "revision_2_results": two,
        "day_revision": day["revision"],
        "day_state": day["state"],
        "results_by_revision": {
            str(revision): {"superseded": revision < day["revision"], "rows": rows}
            for revision, rows in kept
        },
    }


def event_after_load() -> Row:
    rows = quality.rides()
    rows[-1]["ended_at"] = datetime(2026, 11, 29, 2, 30)
    con, _ = batch(rows)
    return {"age_minutes": quality.counts(con, 1)["age_minutes"]} | judged(con)


def capture() -> dict[str, Row]:
    version = duckdb.connect().execute("SELECT version()").fetchone()
    assert version is not None
    head = {"kind": "duckdb run", "engine": f"DuckDB {version[0]}"}
    cases = {
        "empty_batch": empty_batch(),
        "no_manifest": judged(quality.connect()),
        "manifest_zero": judged(batch([], listed=[])[0]),
        **loader_cases(),
        "checker_rerun": checker_rerun(),
        "revision_2_then_1": corrected_day(),
        "event_after_load": event_after_load(),
    }
    out = {"checks.json": head | planted_batch(), "edge-cases.json": head | {"cases": cases}}
    return json.loads(dump(out))  # the same plain values a reader of the files gets


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, value in capture().items():
        (OUT / name).write_text(dump(value), encoding="utf-8", newline="\n")
        print(f"wrote {(OUT / name).relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
