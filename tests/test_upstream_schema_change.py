"""G3 upstream schema change: the SQL the sheet prints, run on a real in-process DuckDB.

No Kafka: a partition is a hand-typed list of (offset, bytes). Expected outcomes are worked by
hand from the protocol in content/claims/g3.md.
"""

import json
import re
import sys
from pathlib import Path
from typing import Any

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SQL = ROOT / "sql" / "upstream-schema-change"
DATA = ROOT / "data" / "upstream-schema-change"

import capture_upstream_schema_change as capture_g3  # noqa: E402

from sdde import schema_change as s  # noqa: E402


@pytest.fixture
def con() -> duckdb.DuckDBPyConnection:
    return s.connect()


def statements(text: str) -> str:
    return " ".join(text.split()).rstrip(";")


def printed(con: duckdb.DuckDBPyConnection, name: str) -> list[tuple[Any, ...]]:
    """The file exactly as the sheet prints it, literals and all."""
    return con.execute((SQL / f"{name}.sql").read_text("utf-8")).fetchall()


def rides(con: duckdb.DuckDBPyConnection) -> list[tuple[Any, ...]]:
    return con.execute("SELECT * FROM rides ORDER BY ride_id").fetchall()


def event(ride: str, version: int, status: str = "completed", **fare: Any) -> bytes:
    return json.dumps({"ride_id": ride, "version": version, **fare, "status": status}).encode()


def record(offset: int, raw: bytes) -> s.Record:
    return s.Record("rides", 3, offset, raw)


def test_the_files_run_the_sql_the_sheet_prints() -> None:
    sheet = (ROOT / "content" / "claims" / "g3.md").read_text("utf-8")
    blocks = re.findall(r"```sql\n(.*?)```", sheet, re.S)
    assert len(blocks) == 3
    for name, block in zip(("seen_insert", "upsert", "repair_fill"), blocks, strict=True):
        assert statements((SQL / f"{name}.sql").read_text("utf-8")) == statements(block), name


def test_the_printed_upsert_inserts_once_and_ignores_a_repeat(
    con: duckdb.DuckDBPyConnection,
) -> None:
    assert printed(con, "upsert") == [(1,)]
    assert printed(con, "upsert") == [(0,)]
    assert rides(con) == [("r902", 1, 420, "completed")]


def test_the_upsert_applies_a_higher_version_and_not_an_older_one(
    con: duckdb.DuckDBPyConnection,
) -> None:
    assert s.load(con, record(1, event("r902", 1, fare_cents=420))) == "applied"
    assert s.load(con, record(2, event("r902", 2, fare_cents=500))) == "applied"
    assert s.load(con, record(3, event("r902", 1, fare_cents=420))) == "superseded"
    assert rides(con) == [("r902", 2, 500, "completed")]
    assert printed(con, "upsert") == [(0,)]  # the printed version 1 changes nothing either
    assert rides(con) == [("r902", 2, 500, "completed")]


def test_the_seen_insert_does_nothing_on_conflict(con: duckdb.DuckDBPyConnection) -> None:
    assert printed(con, "seen_insert") == [(1204337,)]
    assert printed(con, "seen_insert") == []  # no error, no row


def test_a_crash_before_the_offset_commit_writes_nothing_the_second_time(
    con: duckdb.DuckDBPyConnection,
) -> None:
    first = record(1204337, event("r902", 1, fare="4.20"))
    assert s.load(con, first) == "applied"
    before = rides(con)
    assert s.load(con, first) == "already_seen"
    assert rides(con) == before
    assert con.execute("SELECT count(*) FROM seen").fetchall() == [(1,)]


def test_the_same_version_with_other_content_is_parked_as_a_conflict(
    con: duckdb.DuckDBPyConnection,
) -> None:
    s.load(con, record(1, event("r903", 1, fare="3.00")))
    assert s.load(con, record(2, event("r903", 1, fare="3.00"))) == "repeat"
    assert s.load(con, record(3, event("r903", 1, fare="9.00"))) == "conflict"
    assert rides(con) == [("r903", 1, 300, "completed")]
    assert s.parked(con) == [(3, "conflict", "open")]


def test_repair_mode_fills_an_empty_fare_only(con: duckdb.DuckDBPyConnection) -> None:
    first = record(1, event("r9", 1, fare="2.50"))
    assert s.load(con, first, read=s.read_lenient) == "applied"
    assert rides(con) == [("r9", 1, None, "completed")]
    assert s.load(con, first) == "already_seen"  # a plain replay stops at the seen row
    assert s.load(con, record(2, event("r9", 1, fare="2.50"))) == "conflict"  # normal loading
    assert rides(con) == [("r9", 1, None, "completed")]
    other = record(3, event("r9", 1, "cancelled", fare="2.50"))
    assert s.load(con, other, repair=True) == "conflict"  # another difference is not filled
    assert s.load(con, first, repair=True) == "applied"
    assert rides(con) == [("r9", 1, 250, "completed")]
    changed = record(4, event("r9", 1, fare="9.00"))
    assert s.load(con, changed, repair=True) == "conflict"  # a stored fare is never overwritten
    assert rides(con) == [("r9", 1, 250, "completed")]


@pytest.mark.parametrize(
    ("stored_fare", "stored_status", "wrote", "fare_after"),
    [(None, "completed", 1, 420), (400, "completed", 0, 400), (None, "cancelled", 0, None)],
)
def test_the_printed_repair_statement(
    con: duckdb.DuckDBPyConnection,
    stored_fare: int | None,
    stored_status: str,
    wrote: int,
    fare_after: int | None,
) -> None:
    con.execute("INSERT INTO rides VALUES ('r902', 1, ?, ?)", [stored_fare, stored_status])
    assert printed(con, "repair_fill") == [(wrote,)]
    assert rides(con) == [("r902", 1, fare_after, stored_status)]


def test_a_parked_older_version_replays_as_superseded(con: duckdb.DuckDBPyConnection) -> None:
    old = record(1, event("r7", 2, fare="1.00"))
    assert s.load(con, old, read=s.read_old, park=True) == "parked"
    assert s.load(con, record(2, event("r7", 3, fare="2.00"))) == "applied"
    assert s.replay(con, old) == "superseded"
    assert rides(con) == [("r7", 3, 200, "completed")]
    assert s.parked(con) == [(1, "unreadable", "superseded")]
    assert con.execute("SELECT outcome FROM seen ORDER BY kafka_offset").fetchall() == [
        ("superseded",),
        ("applied",),
    ]


def test_a_parked_record_replays_as_applied_once_the_reader_is_fixed(
    con: duckdb.DuckDBPyConnection,
) -> None:
    old = record(1, event("r902", 1, fare="4.20"))
    assert s.load(con, old, read=s.read_old, park=True) == "parked"
    assert rides(con) == []
    assert s.replay(con, old) == "applied"  # the default reader accepts both shapes
    assert rides(con) == [("r902", 1, 420, "completed")]
    assert s.parked(con) == [(1, "unreadable", "applied")]
    assert con.execute("SELECT outcome FROM seen").fetchall() == [("applied",)]


@pytest.mark.parametrize(
    "raw",
    [
        event("r904", 1, fare="4.205"),  # not a whole number of cents
        event("r904", 1, fare=4.2),  # a float, not the decimal string
        event("r904", 1, fare="NaN"),
        event("r904", 1, fare="30000000.00"),  # 3,000,000,000 cents: over the 32-bit column
        event("r904", 1),
        b"{not json",
    ],
)
def test_what_cannot_be_read_is_parked_with_its_bytes(
    con: duckdb.DuckDBPyConnection, raw: bytes
) -> None:
    assert s.load(con, record(1, raw), park=True) == "parked"
    assert con.execute("SELECT raw FROM parked").fetchall() == [(raw,)]
    assert rides(con) == []
    assert s.replay(con, record(1, raw)) == "parked"  # still unreadable, still open
    assert s.parked(con) == [(1, "unreadable", "open")]


def test_the_old_reader_stops_at_the_new_shape_and_writes_nothing(
    con: duckdb.DuckDBPyConnection,
) -> None:
    with pytest.raises(s.Unreadable):
        s.load(con, record(1204337, event("r902", 1, fare="4.20")), read=s.read_old)
    assert rides(con) == []
    assert con.execute("SELECT count(*) FROM seen").fetchall() == [(0,)]


def test_the_incident_run() -> None:
    out = capture_g3.capture()
    assert out == capture_g3.capture()
    assert (DATA / "incident.json").read_bytes() == capture_g3.dump(out).encode()
    assert out["engine"] == "DuckDB v2.0.1"
    stuck = out["stuck"]
    assert (stuck["committed_offset"], stuck["end_offset"], stuck["lag"]) == (1204337, 1204344, 7)
    repaired = out["repaired"]
    assert [(r["offset"], r["outcome"]) for r in repaired["outcomes"]] == [
        (1204337, "applied"),
        (1204338, "applied"),
        (1204339, "applied"),
        (1204340, "parked"),
        (1204341, "repeat"),
        (1204342, "conflict"),
        (1204343, "superseded"),
    ]
    assert repaired["proof"] == {"seen_from_stuck": 7, "end_minus_start": 7}
    assert [(r["ride_id"], r["version"], r["fare_cents"]) for r in repaired["rides"]] == [
        ("r900", 1, 300),
        ("r901", 2, 350),
        ("r902", 2, 420),
        ("r903", 1, 300),
    ]
    assert out["crash_reread"] == "already_seen"
