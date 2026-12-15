"""P09 idempotency keys: retry loyalty point awards on PostgreSQL 19 and capture what happened.

`uv run python scripts/capture_patterns.py` writes data/patterns/p09/captured/capture.json from the
committed orders and sql/patterns/p09/. Needs Docker; stops the container when done.
Argument `p01`, `p02`, `p05`, `p08`, `p10`, `p11`, `p13`, `p15`, `p16`, `p22`, `p23`, `p25`,
`p27`, `p28`, `p29`, `p30`, `p31`, `m7`, `h4`, `b4`, `a8`, `b9` (Docker) or
`p03`, `p04`, `p06`, `p07`, `p12`, `p14`, `p17`,
`p18`, `p19`, `p20`, `p26`, `p32`, `g21`, `f6`, `p33`, `m6`, `a1` (no Docker) runs that one;
`--mutate` after it runs the mutated copy.
"""

import csv
import importlib
import json
import subprocess
import sys
import time
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, LiteralString, cast

import psycopg

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "sql" / "patterns" / "p09"
ORDERS = ROOT / "data" / "orders" / "generated" / "orders.csv"
OUT = ROOT / "data" / "patterns" / "p09" / "captured" / "capture.json"
COMPOSE = ["docker", "compose", "--file", str(SQL / "compose.yml")]
DSN = "host=127.0.0.1 port=55439 user=sdde dbname=sdde"

Row = dict[str, Any]


def awards() -> list[Row]:
    """The first four committed orders: one point per whole US dollar."""
    with ORDERS.open(encoding="utf-8", newline="") as file:
        orders = list(csv.DictReader(file))[:4]
    return [
        {
            "key": f"order-points:{o['order_id']}",
            "order_id": o["order_id"],
            "customer_id": o["customer_id"],
            "points": int(Decimal(o["amount"])),
        }
        for o in orders
    ]


def statement(name: str) -> LiteralString:
    return cast("LiteralString", (SQL / name).read_text(encoding="utf-8"))  # a committed file


def run(conn: psycopg.Connection, name: str, params: Row | None = None) -> list[Row]:
    cur = conn.execute(statement(name), params)
    if cur.description is None:
        return []
    columns = [c.name for c in cur.description]
    return [dict(zip(columns, row, strict=True)) for row in cur.fetchall()]


def send(conn: psycopg.Connection, name: str, award: Row) -> Row:
    """One delivery: what was sent and the rows the statement returned."""
    return {"sent": award, "returned": run(conn, name, award)}


def deliver(conn: psycopg.Connection, award: Row) -> Row:
    """Insert; when nothing comes back, compare the stored row before answering the sender."""
    out = send(conn, "insert_keyed.sql", award)
    if out["returned"]:
        return out | {"verdict": "new"}
    stored = run(conn, "read_key.sql", award)
    same = all(stored[0][name] == award[name] for name in ("order_id", "customer_id", "points"))
    return out | {"stored": stored, "verdict": "duplicate" if same else "conflict"}


def wait_for_lock(watch: psycopg.Connection, second: Future[list[Row]]) -> list[Row]:
    """Sender B's wait on sender A's transaction, or an error: nothing else counts as blocked."""
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if second.done():
            second.result()  # raises sender B's own error, if it had one
            break
        waiting = run(watch, "waiting.sql")
        if waiting and (waiting[0]["wait_event_type"], waiting[0]["wait_event"]) == (
            "Lock",
            "transactionid",
        ):
            return waiting
        time.sleep(0.05)
    raise RuntimeError("sender B never waited on sender A's transaction")


def race(first_ends_with: str, award: Row) -> Row:
    """Sender A inserts and holds its transaction; sender B inserts the same key meanwhile."""
    with (
        psycopg.connect(DSN, application_name="sender-a") as a,
        psycopg.connect(
            DSN, application_name="sender-b", autocommit=True, options="-c statement_timeout=60s"
        ) as b,
        psycopg.connect(DSN, autocommit=True) as watch,
        ThreadPoolExecutor(max_workers=1) as pool,
    ):
        first = run(a, "insert_keyed.sql", award)
        second = pool.submit(run, b, "insert_keyed.sql", award)
        try:
            waiting = wait_for_lock(watch, second)
        except BaseException:
            a.rollback()  # frees sender B so the pool can close
            raise
        blocked = not second.done()
        (a.commit if first_ends_with == "commit" else a.rollback)()
        returned = second.result(timeout=20)
        return {
            "sent": award,
            "first_returned": first,
            "second_blocked": blocked,
            "waiting": waiting,
            "first_ends_with": first_ends_with,
            "second_returned": returned,
            "rows": run(watch, "rows_ledger.sql"),
        }


def capture(conn: psycopg.Connection) -> Row:
    conn.execute(statement("001_schema.sql"))
    one, two, three, four = awards()
    # The reply to the second award is lost, so the sender sends that one again.
    deliveries = [one, two, two, three]
    no_key = {
        "deliveries": [send(conn, "insert_no_key.sql", a) for a in deliveries],
        "rows": run(conn, "rows_no_key.sql"),
    }
    keyed = {
        "deliveries": [deliver(conn, a) for a in deliveries],
        "rows": run(conn, "rows_ledger.sql"),
    }
    try:
        run(conn, "insert_plain.sql", two)
        raise RuntimeError("the duplicate key was accepted")
    except psycopg.errors.UniqueViolation as exc:
        error = {
            "sqlstate": exc.sqlstate,
            "message": exc.diag.message_primary,
            "detail": exc.diag.message_detail,
        }
    reused = deliver(conn, two | {"points": two["points"] * 2})
    version = conn.execute("SHOW server_version").fetchone()
    assert version
    commit = race("commit", four)
    run(conn, "delete_key.sql", four)  # the second branch starts from the same three rows
    rollback = race("rollback", four)
    # A key made at send time is new on every attempt, so the table has nothing to refuse.
    per_attempt = [
        send(conn, "insert_keyed.sql", two | {"key": f"{two['key']}:attempt-{n}"}) for n in (1, 2)
    ]
    return {
        "server_version": version[0].split()[0],
        "captured_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))},
        "no_key": no_key,
        "keyed": keyed,
        "plain_insert_error": error,
        "reused_key": reused,
        "race_commit": commit,
        "race_rollback": rollback,
        "per_attempt_key": per_attempt,
    }


def main() -> int:
    names = (
        "p01",
        "p02",
        "p03",
        "p04",
        "p05",
        "p06",
        "p07",
        "p08",
        "p10",
        "p11",
        "p12",
        "p13",
        "p14",
        "p15",
        "p16",
        "p17",
        "p18",
        "p19",
        "p20",
        "p22",
        "p23",
        "p25",
        "p27",
        "p28",
        "p26",
        "p29",
        "p30",
        "p31",
        "p32",
        "g21",
        "f6",
        "p33",
        "m6",
        "m7",
        "a1",
        "h4",
        "b4",
        "a8",
        "b9",
    )
    if sys.argv[1:2] in [[n] for n in names]:
        module = importlib.import_module(f"capture_{sys.argv[1]}")
        return module.main("--mutate" in sys.argv)
    # The default runs `down --volumes`, so a mistyped id must not reach it.
    if sys.argv[1:] not in ([], ["p09"]):
        print(f"error: unknown capture {' '.join(sys.argv[1:])!r}", file=sys.stderr)
        return 2
    try:
        subprocess.run([*COMPOSE, "up", "--detach", "--wait", "--wait-timeout", "120"], check=True)
        with psycopg.connect(DSN, autocommit=True) as conn:
            result = capture(conn)
    except (OSError, RuntimeError, subprocess.CalledProcessError, psycopg.Error) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    finally:
        subprocess.run([*COMPOSE, "down", "--volumes"], check=False)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT).as_posix()} (PostgreSQL {result['server_version']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
