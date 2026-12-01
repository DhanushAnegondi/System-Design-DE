"""D1: one day of rides, five checks and a verdict each, on an in-process DuckDB.

The data is our seed and the verdict and loader rules are ours (content/claims/d1.md). The SQL is in
sql/quality-dimension-checks/. One day per database, one loader and one checker at a time.
"""

import hashlib
import json
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "quality-dimension-checks"
DAY = date(2026, 11, 28)
LOADED_AT = datetime(2026, 11, 29, 2, 0)
NEWEST_END = datetime(2026, 11, 28, 23, 50)
LIMIT_MINUTES = 180
CHECKS = ("completeness", "uniqueness", "validity", "consistency", "freshness")
STATIONS = [f"S{n:02}" for n in range(1, 11)]

# planted defects, listed in data/quality-dimension-checks/DEFECTS.md
MISSING = ("R101", "R102", "R103")
REPEATED = ("R001", "R002", "R003")
EMPTY_FARE = ("R010", "R020", "R030", "R040")
NEGATIVE_FARE = ("R050", "R060")
UNKNOWN_STATION = tuple(f"R{n}" for n in range(201, 206))

Row = dict[str, Any]


def rides() -> list[Row]:
    """The 300 rides as they should be: one ending every 3 minutes, the last at 23:50."""
    return [
        {
            "ride_id": f"R{n:03}",
            "station_id": STATIONS[n % len(STATIONS)],
            "started_at": NEWEST_END - timedelta(minutes=3 * (300 - n) + 12),
            "ended_at": NEWEST_END - timedelta(minutes=3 * (300 - n)),
            "fare_cents": 150 + 50 * (n % 7),
            "status": "completed",
        }
        for n in range(1, 301)
    ]


def planted() -> list[Row]:
    """The batch as loaded: still 300 rows."""
    rows = [r for r in rides() if r["ride_id"] not in MISSING]
    for row in rows:
        if row["ride_id"] in EMPTY_FARE:
            row["fare_cents"] = None
        elif row["ride_id"] in NEGATIVE_FARE:
            row["fare_cents"] = -row["fare_cents"]
        if row["ride_id"] in UNKNOWN_STATION:
            row["station_id"] = "S99"
    return rows + [dict(r) for r in rows if r["ride_id"] in REPEATED]


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute((SQL / "schema.sql").read_text("utf-8"))
    con.executemany("INSERT INTO stations VALUES (?)", [[s] for s in STATIONS])
    return con


def query(con: duckdb.DuckDBPyConnection, name: str, revision: int) -> Row:
    """The one row of sql/quality-dimension-checks/<name>.sql."""
    cursor = con.execute(
        (SQL / f"{name}.sql").read_text("utf-8"), {"day": DAY, "revision": revision}
    )
    row = cursor.fetchone()
    assert row is not None and cursor.description is not None
    return {column[0]: value for column, value in zip(cursor.description, row, strict=True)}


def send_manifest(con: duckdb.DuckDBPyConnection, revision: int, ride_ids: list[str]) -> str:
    """The source's closed list of what it sent. Returns its hash."""
    text = json.dumps([DAY.isoformat(), revision, len(ride_ids), ride_ids])
    digest = hashlib.sha256(text.encode()).hexdigest()
    con.execute("INSERT INTO manifests VALUES (?, ?, ?, ?)", [DAY, revision, len(ride_ids), digest])
    if ride_ids:
        con.executemany(
            "INSERT INTO expected_rides VALUES (?, ?, ?)", [[DAY, revision, i] for i in ride_ids]
        )
    return digest


def write(
    con: duckdb.DuckDBPyConnection,
    revision: int,
    rows: list[Row],
    digest: str,
    loaded_at: datetime,
    crash: bool = False,
) -> None:
    """Rows and load record in one transaction, without looking first. `crash`: die uncommitted."""
    con.begin()
    try:
        if rows:
            con.executemany(
                "INSERT INTO rides VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                [[DAY, revision, *row.values()] for row in rows],
            )
        con.execute("INSERT INTO loads VALUES (?, ?, ?, ?)", [DAY, revision, digest, loaded_at])
        if crash:
            raise RuntimeError("crash before commit")
        con.commit()
    except BaseException:
        con.rollback()
        raise


def load(
    con: duckdb.DuckDBPyConnection,
    revision: int,
    rows: list[Row],
    digest: str,
    loaded_at: datetime,
) -> str:
    found = con.execute(
        "SELECT manifest_hash FROM loads WHERE day = ? AND revision = ?", [DAY, revision]
    ).fetchone()
    if found:
        return "already loaded" if found[0] == digest else "refused"
    write(con, revision, rows, digest, loaded_at)
    return "loaded"


def counts(con: duckdb.DuckDBPyConnection, revision: int) -> Row:
    """What each query returns, before any verdict rule."""
    raw = {name: query(con, name, revision)["failing"] for name in CHECKS[:4]}
    raw["unlisted"] = query(con, "unlisted", revision)["failing"]
    raw["age_minutes"] = query(con, "freshness", revision)["age_minutes"]
    return raw


def freshness_verdict(revision: int, age: int | None) -> str:
    """A correction arrives late by nature, so only revision 1 has the limit."""
    if age is None:
        return "not_evaluated"
    return "pass" if age >= 0 and (revision >= 2 or age <= LIMIT_MINUTES) else "fail"


def _judge(con: duckdb.DuckDBPyConnection, revision: int) -> list[Row]:
    key = [DAY, revision]
    where = "WHERE day = ? AND revision = ?"
    manifest = con.execute(f"SELECT 1 FROM manifests {where}", key).fetchone()
    loaded = con.execute(f"SELECT 1 FROM loads {where}", key).fetchone()
    out: list[Row] = [
        {"check": c, "failing": None, "age_minutes": None, "verdict": "waiting"} for c in CHECKS
    ]
    if not manifest or not loaded:
        return out
    raw = counts(con, revision)
    empty = query(con, "batch_totals", revision)["stored"] == 0
    for row in out:
        name = row["check"]
        if name == "completeness":
            row["failing"] = raw["completeness"] + raw["unlisted"]
            row["verdict"] = "fail" if row["failing"] else "pass"
        elif empty:  # a check that saw nothing has not passed
            row["verdict"] = "not_evaluated"
        elif name == "freshness":
            row["age_minutes"] = raw["age_minutes"]
            row["verdict"] = freshness_verdict(revision, raw["age_minutes"])
        else:
            row["failing"] = raw[name]
            row["verdict"] = "fail" if raw[name] else "pass"
    return out


def check(con: duckdb.DuckDBPyConnection, revision: int) -> list[Row]:
    """Judge one batch and replace its five result rows in one transaction."""
    con.begin()
    try:
        out = _judge(con, revision)
        con.execute("DELETE FROM results WHERE day = ? AND revision = ?", [DAY, revision])
        con.executemany(
            "INSERT INTO results VALUES (?, ?, ?, ?, ?, ?)",
            [[DAY, revision, *row.values()] for row in out],
        )
        con.commit()
    except BaseException:
        con.rollback()
        raise
    return out


def day_verdict(con: duckdb.DuckDBPyConnection) -> Row:
    """The highest manifest revision decides; lower revisions' results are superseded."""
    top = con.execute(
        "SELECT revision, ride_count FROM manifests WHERE day = ? ORDER BY revision DESC LIMIT 1",
        [DAY],
    ).fetchone()
    if top is None:
        return {"revision": None, "state": "provisional"}
    found = con.execute(
        "SELECT verdict FROM results WHERE day = ? AND revision = ?", [DAY, top[0]]
    ).fetchall()
    verdicts = [v for (v,) in found]
    if len(verdicts) < len(CHECKS) or "waiting" in verdicts:
        state = "provisional"
    elif "fail" in verdicts:
        state = "not publishable"
    else:
        state = "needs confirmation" if top[1] == 0 else "publishable"
    return {"revision": top[0], "state": state}
