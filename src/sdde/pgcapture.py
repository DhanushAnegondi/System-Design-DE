"""Shared by the M1 to M3 captures: named SQL steps, one statement each, and observed results."""

import re
import subprocess
import sys
import time
from collections.abc import Callable
from concurrent.futures import Future
from contextlib import suppress
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, LiteralString, cast

import psycopg

ROOT = Path(__file__).resolve().parents[2]
COMPOSE_FILE = ROOT / "sql" / "modeling" / "bike-share" / "compose.yml"
CONNECT: dict[str, Any] = {"host": "127.0.0.1", "port": 55436, "user": "sdde", "dbname": "sdde"}

Conn = psycopg.Connection[Any]


def steps(path: Path) -> dict[str, str]:
    """The statements of a file, keyed by the `-- step: name` line above each."""
    parts = re.split(r"^-- step: (\w+)\n", path.read_text(encoding="utf-8"), flags=re.M)
    return {name: body.strip() for name, body in zip(parts[1::2], parts[2::2], strict=True)}


def script(conn: Conn, path: Path) -> None:
    conn.execute(cast("LiteralString", path.read_text(encoding="utf-8")))


def plain(value: Any) -> Any:
    return str(value) if isinstance(value, Decimal | date) else value


def query(conn: Conn, statement: str, params: Any = None) -> list[list[Any]]:
    cur = conn.execute(cast("LiteralString", statement), params)
    return [[plain(v) for v in row] for row in cur.fetchall()] if cur.description else []


def run(conn: Conn, statement: str, params: Any = None) -> dict[str, Any]:
    """One statement under its own savepoint: its rows, or the SQLSTATE the server raised."""
    out: dict[str, Any] = {"sql": statement}
    try:
        with conn.transaction():
            cur = conn.execute(cast("LiteralString", statement), params)
            if cur.description:
                out["columns"] = [c.name for c in cur.description]
                out["rows"] = [[plain(v) for v in row] for row in cur.fetchall()]
            out["row_count"] = cur.rowcount
    except psycopg.Error as exc:
        out["sqlstate"] = exc.sqlstate
        out["column"] = exc.diag.column_name
        out["constraint"] = exc.diag.constraint_name
    return out


def session() -> Conn:
    """A second connection: an independent reader, or a loader to cut off."""
    return psycopg.connect(**CONNECT, autocommit=True)


def wait_until(probe: Any, future: Future[Any]) -> Any:
    """What `probe` returns once it is non-empty, while `future` is still running."""
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if future.done():
            future.result()  # raises its own error, if it had one
            break
        if found := probe():
            return found
        time.sleep(0.05)
    raise RuntimeError("the other session was never seen waiting")


class Crash(Exception):
    """A failure the capture raises on purpose between two writes."""


def crashes(action: Callable[[], Any]) -> None:
    with suppress(Crash):
        action()


def literal(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int | Decimal):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def inserts(schema: str, rows: dict[str, list[dict[str, Any]]], source: str) -> str:
    parts = [f"-- Written by {source} (fixed input). Do not edit by hand."]
    for table, records in rows.items():
        values = ",\n".join(
            "    (" + ", ".join(literal(v) for v in r.values()) + ")" for r in records
        )
        parts.append(f"INSERT INTO {schema}.{table} ({', '.join(records[0])})\nVALUES\n{values};")
    return "\n\n".join(parts) + "\n"


def server(capture: Callable[[Conn], dict[str, Any]], out: Path) -> int:
    """Start PostgreSQL 16, run `capture`, write its result, remove the container."""
    import json

    compose = ["docker", "compose", "--file", str(COMPOSE_FILE)]
    try:
        subprocess.run([*compose, "up", "--detach", "--wait", "--wait-timeout", "120"], check=True)
        with psycopg.connect(**CONNECT, autocommit=True) as conn:
            version = query(conn, "SHOW server_version")[0][0]
            result = capture(conn)
    except (OSError, subprocess.CalledProcessError, psycopg.Error) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    finally:
        subprocess.run([*compose, "down", "--volumes"], check=False)
    head = {"server_version": version, "captured_at": datetime.now(UTC).isoformat("T", "seconds")}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(head | result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} (PostgreSQL {version})")
    return 0
