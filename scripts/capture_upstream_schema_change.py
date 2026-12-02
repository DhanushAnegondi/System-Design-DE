"""G3 upstream schema change: the loader protocol on a real in-process DuckDB. No Kafka.

`uv run python scripts/capture_upstream_schema_change.py`. The partition is hand-typed; no
randomness, no wall clock. Writes data/upstream-schema-change/incident.json.
"""

import json
from pathlib import Path
from typing import Any

import duckdb

from sdde import schema_change as s

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "upstream-schema-change" / "incident.json"
Row = dict[str, Any]
FIRST = 1204335


def old_shape(ride: str, version: int, cents: int, status: str = "completed") -> bytes:
    event = {"ride_id": ride, "version": version, "fare_cents": cents, "status": status}
    return json.dumps(event, separators=(",", ":")).encode()


def new_shape(ride: str, version: int, fare: str) -> bytes:
    event = {"ride_id": ride, "version": version, "fare": fare, "status": "completed"}
    return json.dumps(event, separators=(",", ":")).encode()


PARTITION = [
    s.Record("rides", 3, FIRST + n, raw)
    for n, raw in enumerate(
        (
            old_shape("r900", 1, 300, "started"),
            old_shape("r901", 2, 350),
            new_shape("r902", 1, "4.20"),  # 1204337, the first of the new shape
            new_shape("r903", 1, "3.00"),
            new_shape("r902", 2, "4.20"),
            new_shape("r904", 1, "4.205"),  # not a whole number of cents
            new_shape("r903", 1, "3.00"),  # sent again
            new_shape("r903", 1, "9.00"),  # same version, other content
            new_shape("r902", 1, "4.20"),  # an older version arriving late
        )
    )
]
END = FIRST + len(PARTITION)


def dump(value: Any) -> str:
    return json.dumps(value, indent=1) + "\n"


def rows(con: duckdb.DuckDBPyConnection, sql: str) -> list[Row]:
    cursor = con.execute(sql)
    assert cursor.description is not None
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def tables(con: duckdb.DuckDBPyConnection) -> Row:
    return {
        "rides": rows(con, "SELECT * FROM rides ORDER BY ride_id"),
        "seen": rows(con, "SELECT * FROM seen ORDER BY kafka_offset"),
        "parked": rows(
            con,
            "SELECT kafka_offset, decode(raw) AS raw, reason, status FROM parked "
            "ORDER BY kafka_offset",
        ),
    }


def empty_fare() -> Row:
    """A lenient reader wrote an empty fare; a plain replay, then repair mode."""
    con = s.connect()
    record = s.Record("rides", 3, 1, new_shape("r9", 1, "2.50"))
    s.load(con, record, s.read_lenient)
    before = tables(con)["rides"]
    plain = s.load(con, record)
    repaired = s.load(con, record, repair=True)
    return {
        "before": before,
        "plain_replay": plain,
        "repair_mode": repaired,
        "after": tables(con)["rides"],
    }


def capture() -> Row:
    con = s.connect()
    version = con.execute("SELECT version()").fetchone()
    assert version is not None

    committed = FIRST
    stuck: Row = {}
    for record in PARTITION:
        try:
            s.load(con, record, s.read_old)
        except s.Unreadable as error:
            stuck = {"error": str(error), "record": record.raw.decode()}
            break
        committed = record.offset + 1
    stuck |= {"committed_offset": committed, "end_offset": END, "lag": END - committed}
    stuck |= tables(con)

    waiting = [r for r in PARTITION if r.offset >= committed]
    outcomes = [{"offset": r.offset, "outcome": s.load(con, r, park=True)} for r in waiting]
    # the database committed, the offset commit was lost: the record is read again
    reread = s.load(con, waiting[0], park=True)
    seen = con.execute(
        "SELECT count(*) FROM seen WHERE kafka_offset >= ? AND kafka_offset < ?",
        [committed, END],
    ).fetchone()
    assert seen is not None
    out = {
        "kind": "duckdb run",
        "engine": f"DuckDB {version[0]}",
        "sql": {
            name: (s.SQL / f"{name}.sql").read_text("utf-8")
            for name in ("seen_insert", "upsert", "repair_fill")
        },
        "partition": [{"offset": r.offset, "raw": r.raw.decode()} for r in PARTITION],
        "stuck": stuck,
        "repaired": {
            "outcomes": outcomes,
            "proof": {"seen_from_stuck": seen[0], "end_minus_start": END - committed},
        }
        | tables(con),
        "crash_reread": reread,
        "empty_fare": empty_fare(),
    }
    return json.loads(dump(out))


def main() -> int:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(dump(capture()), encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
