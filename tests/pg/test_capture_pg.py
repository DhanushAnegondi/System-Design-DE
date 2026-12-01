"""The source schema, trigger and extract query against a real Postgres in Docker (PG=1)."""

# pyarrow ships no type stubs, so the scan result is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false

import json
import shutil
import subprocess
import sys
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, LiteralString

import psycopg
import pytest
from pyiceberg.table import Table

from sdde.capture import iceberg

pytestmark = pytest.mark.pg

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "capture_pg.py"
SQL = ROOT / "sql" / "source"
CAPTURED = ROOT / "data" / "orders" / "captured"
COMPOSE = ("docker", "compose", "--file", str(ROOT / "docker-compose.yml"))
DSN = "host=127.0.0.1 port=55432 user=sdde dbname=sdde"
PAST = datetime(2020, 1, 1, tzinfo=UTC)
SIM = datetime(2026, 11, 24, 0, 53, tzinfo=UTC)

Conn = psycopg.Connection[tuple[Any, ...]]


def sql(name: str) -> bytes:
    return (SQL / name).read_bytes()


def run(*args: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [str(a) for a in args], cwd=ROOT, capture_output=True, text=True, timeout=600
    )


@pytest.fixture(scope="module")
def server() -> Iterator[Conn]:
    subprocess.run([*COMPOSE, "up", "--detach", "--wait"], check=True)
    try:
        with psycopg.connect(DSN, autocommit=True) as conn:
            yield conn
    finally:
        subprocess.run([*COMPOSE, "down"], check=True)


@pytest.fixture
def conn(server: Conn) -> Conn:
    server.execute(sql("001_schema.sql"))
    server.execute(sql("002_trigger_updated_at.sql"))
    server.execute("insert into public.customers values ('cus_1', 'h', 'n', 'eu', now())")
    server.execute("insert into public.products values ('SKU-1', 'p', 'office', 10.00)")
    return server


def insert(conn: Conn, order_id: str, updated_at: datetime = PAST) -> None:
    conn.execute(
        "insert into public.orders values "
        "(%s, 'cus_1', 'SKU-1', 1, 10.00, 10.00, 'USD', 'placed', %s, %s)",
        (order_id, PAST, updated_at),
    )


def updated_at(conn: Conn, order_id: str) -> datetime:
    row = conn.execute(
        "select updated_at from public.orders where order_id = %s", (order_id,)
    ).fetchone()
    assert row
    return row[0]


def scalar(conn: Conn, query: LiteralString) -> Any:
    row = conn.execute(query).fetchone()
    assert row
    return row[0]


def test_trigger_stamps_current_timestamp_over_the_writers_value(conn: Conn) -> None:
    with conn.transaction():
        insert(conn, "ord_1")
        assert updated_at(conn, "ord_1") == scalar(conn, "select current_timestamp")
    first = updated_at(conn, "ord_1")
    with conn.transaction():
        conn.execute(
            "update public.orders set status = 'paid', updated_at = %s where order_id = 'ord_1'",
            (PAST,),
        )
        assert updated_at(conn, "ord_1") == scalar(conn, "select current_timestamp")
    assert updated_at(conn, "ord_1") > first


def test_trigger_reads_the_sim_clock_for_one_transaction_only(conn: Conn) -> None:
    with conn.transaction():
        conn.execute("select set_config('sdde.sim_now', %s, true)", (SIM.isoformat(),))
        insert(conn, "ord_1")
    assert updated_at(conn, "ord_1") == SIM
    insert(conn, "ord_2")
    assert updated_at(conn, "ord_2") > PAST and updated_at(conn, "ord_2") != SIM


def test_extract_window_includes_from_and_excludes_to(conn: Conn) -> None:
    stamps = ("00:59:59", "01:00:00", "01:59:59", "02:00:00")
    for number, clock in enumerate(stamps):
        with conn.transaction():
            conn.execute("select set_config('sdde.sim_now', %s, true)", (f"2026-11-24T{clock}Z",))
            insert(conn, f"ord_{number}")
    conn.execute(
        "select set_config('sdde.window_from', '2026-11-24T01:00:00Z', false), "
        "set_config('sdde.window_to', '2026-11-24T02:00:00Z', false)"
    )
    with conn.cursor() as cursor, cursor.copy(sql("010_extract_window.sql")) as copy:
        lines = b"".join(bytes(block) for block in copy).decode().splitlines()
    assert [line.split(",")[0] for line in lines] == ["order_id", "ord_1", "ord_2"]


def test_a_later_commit_from_an_older_transaction_reaches_the_target(
    conn: Conn, tmp_path: Path
) -> None:
    insert(conn, "ord_1")
    conn.execute(
        "select set_config('sdde.window_from', '2020-01-01T00:00:00Z', false), "
        "set_config('sdde.window_to', '2100-01-01T00:00:00Z', false)"
    )

    def load(table: Table) -> None:
        path = tmp_path / "extract.csv"
        with conn.cursor() as cursor, cursor.copy(sql("010_extract_window.sql")) as copy:
            path.write_bytes(b"".join(bytes(block) for block in copy))
        iceberg.merge(table, iceberg._read_rows(path))  # pyright: ignore[reportPrivateUsage]

    change = "update public.orders set status = %s where order_id = 'ord_1'"
    with iceberg.open_catalog(tmp_path / "warehouse") as catalog:
        table = iceberg.create_orders_table(catalog, "db.orders")
        with psycopg.connect(DSN, autocommit=True) as older, older.transaction():
            started = scalar(older, "select current_timestamp")  # T1 takes its time first
            with conn.transaction():
                conn.execute(change, ("paid",))
            t2_stamp = updated_at(conn, "ord_1")
            assert started < t2_stamp
            load(table)  # the target now holds T2's row
            older.execute(change, ("shipped",))
        t1_stamp = updated_at(conn, "ord_1")
        load(table)
        [stored] = table.scan().to_arrow().to_pylist()
    assert (stored["status"], t1_stamp > t2_stamp) == ("shipped", True), (t1_stamp, t2_stamp)


def captured_bytes(root: Path) -> dict[str, bytes]:
    return {
        p.relative_to(root).as_posix(): p.read_bytes()
        for folder in ("extract", "source")
        for p in sorted((root / folder).glob("*"))
    }


def test_script_reproduces_the_committed_capture_on_a_used_database(
    server: Conn, tmp_path: Path
) -> None:
    for attempt in ("first", "second"):
        out = tmp_path / attempt
        result = run(sys.executable, SCRIPT, "--no-compose", "--out", out)
        assert result.returncode == 0, result.stderr
        assert captured_bytes(out) == captured_bytes(CAPTURED)
        assert len(captured_bytes(out)) == 9


def test_script_exits_1_when_the_output_cannot_be_written(server: Conn, tmp_path: Path) -> None:
    out = tmp_path / "taken"
    out.write_text("a file, not a directory", encoding="utf-8")
    result = run(sys.executable, SCRIPT, "--no-compose", "--out", out)
    assert result.returncode == 1, result.stdout
    assert f"cannot write {out}" in result.stderr
    assert "Traceback" not in result.stderr


def test_script_exits_1_when_postgres_rejects_a_row(server: Conn, tmp_path: Path) -> None:
    generated = tmp_path / "generated"
    shutil.copytree(ROOT / "data" / "orders" / "generated", generated)
    path = generated / "customers.csv"
    path.write_bytes(path.read_bytes().replace(b",eu,", b",moon,", 1))
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--no-compose", "--generated", generated, "--out", out)
    assert result.returncode == 1, result.stdout
    assert "capture failed" in result.stderr
    assert "Traceback" not in result.stderr
    assert not out.exists()


def test_overlap_comes_from_the_assumptions_file(server: Conn, tmp_path: Path) -> None:
    assumptions = tmp_path / "assumptions.yaml"
    assumptions.write_text("loads: {overlap_minutes: 0}", encoding="utf-8")
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--no-compose", "--assumptions", assumptions, "--out", out)
    assert result.returncode == 0, result.stderr
    meta = json.loads((out / "extract" / "load_0003.meta.json").read_text(encoding="utf-8"))
    assert meta["overlap_minutes"] == 0
    extract = (out / "extract" / "load_0003.csv").read_text(encoding="utf-8")
    assert "ord_5012," in extract
    assert "ord_4977," not in extract and "ord_4821," not in extract


def test_script_writes_to_data_orders_captured_by_default(server: Conn, tmp_path: Path) -> None:
    # A copy of the script resolves its defaults under tmp_path, so the committed capture is safe.
    (tmp_path / "scripts").mkdir()
    script = shutil.copy(SCRIPT, tmp_path / "scripts")
    data = tmp_path / "data" / "orders"
    shutil.copytree(ROOT / "data" / "orders" / "generated", data / "generated")
    shutil.copy(ROOT / "data" / "orders" / "assumptions.yaml", data)
    result = run(sys.executable, script, "--no-compose")
    assert result.returncode == 0, result.stderr
    assert captured_bytes(data / "captured") == captured_bytes(CAPTURED)


def test_script_exits_1_when_the_replay_contradicts_the_history(
    server: Conn, tmp_path: Path
) -> None:
    generated = tmp_path / "generated"
    shutil.copytree(ROOT / "data" / "orders" / "generated", generated)
    path = generated / "order_changes.csv"
    text = path.read_text(encoding="utf-8")
    # ord_5012 now starts after the last load window, so the planted retry has no row.
    for old, new in (
        ("ord_5012,1,placed,2026-11-24T01:10:00Z", "ord_5012,1,placed,2026-11-24T02:10:00Z"),
        ("ord_5012,2,paid,2026-11-24T01:20:00Z", "ord_5012,2,paid,2026-11-24T02:20:00Z"),
    ):
        assert old in text
        text = text.replace(old, new)
    path.write_bytes(text.encode())
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--no-compose", "--generated", generated, "--out", out)
    assert result.returncode == 1, result.stdout + result.stderr
    assert "capture failed" in result.stderr
    assert "Traceback" not in result.stderr
    assert not out.exists()


# Last: it takes the container down, as `make capture-pg` does.
def test_make_capture_pg_starts_captures_and_stops(server: Conn, tmp_path: Path) -> None:
    server.close()
    subprocess.run([*COMPOSE, "down"], check=True)
    out = tmp_path / "out with ( spaces )"
    result = run("make", "capture-pg", f"OUT={out}")
    assert result.returncode == 0, result.stdout + result.stderr
    assert captured_bytes(out) == captured_bytes(CAPTURED)
    assert run(*COMPOSE, "ps", "--all", "--quiet").stdout.strip() == ""
