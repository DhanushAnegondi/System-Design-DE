"""CDC without Snowflake: a watermark extract and logical decoding, captured on PostgreSQL 19.

`uv run python scripts/capture_cdc_methods.py` writes data/cdc/methods/captured/capture.json from
sql/cdc/methods/. Needs Docker (compose service cdc-postgres); removes the container when done.
`--mutate` drops the overlap from the second extract and writes results/batch5/mutant-methods.json.
"""

import json
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import psycopg

from sdde.pgcapture import Conn, query, script, steps

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "sql" / "cdc" / "methods"
OUT = ROOT / "data" / "cdc" / "methods" / "captured" / "capture.json"
CONNECT: dict[str, Any] = {"host": "127.0.0.1", "port": 55434, "user": "sdde", "dbname": "sdde"}
COMPOSE = [
    *("docker", "compose", "--file", str(ROOT / "docker-compose.yml")),
    *("--project-name", "sdde-cdc-methods", "--profile", "cdc"),
]


def extract(conn: Conn, statement: str, since: str) -> tuple[list[list[Any]], str]:
    """Read rows changed after `since`, upsert them by key, return them and the new watermark."""
    upsert = steps(SQL / "watermark.sql")["upsert"]
    rows = query(conn, statement, {"since": since})
    for row in rows:
        query(conn, upsert, row)
    return [r[:4] for r in rows], max([since, *(r[4] for r in rows)])


def capture(conn: Conn, mutate: bool) -> dict[str, Any]:
    change = steps(SQL / "changes.sql")
    mark = steps(SQL / "watermark.sql")
    log = steps(SQL / "logical.sql")
    if mutate:
        mark["extract_overlap"] = mark["extract"]

    script(conn, SQL / "schema.sql")
    query(conn, change["seed"])
    first, watermark = extract(conn, mark["extract"], "2026-07-01 00:00:00")
    for name in ("pay", "refund", "remove"):
        query(conn, change[name])
    second, watermark = extract(conn, mark["extract"], watermark)
    deleted = {
        "first_extract": first,
        "second_extract": second,
        "source": query(conn, mark["source"]),
        "target": query(conn, mark["target"]),
        "keys_only_in_target": [r[0] for r in query(conn, mark["keys_only_in_target"])],
    }

    # Session A stamps its row first and commits last.
    with psycopg.connect(**CONNECT) as held:
        query(held, change["insert_held"])
        query(conn, change["insert_fast"])
        while_open, watermark = extract(conn, mark["extract"], watermark)
        held.commit()
    next_rows, _ = extract(conn, mark["extract"], watermark)
    overlap, _ = extract(conn, mark["extract_overlap"], watermark)
    late = {
        "extract_while_open": while_open,
        "watermark": watermark,
        "next_extract": next_rows,
        "overlap_extract": overlap,
        "target_after_overlap": query(conn, mark["target"]),
    }

    script(conn, SQL / "schema.sql")
    query(conn, log["create_slot"])
    for name in ("seed", "pay", "refund", "remove"):
        query(conn, change[name])
    reads = {
        name: [r[0] for r in query(conn, log[step])]
        for name, step in (
            ("peek_first", "peek"),
            ("peek_second", "peek"),
            ("get_first", "get"),
            ("get_second", "get"),
        )
    }
    query(conn, log["drop_slot"])
    return {
        "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))},
        "watermark": deleted,
        "late_commit": late,
        "logical": reads | {"slots_after_drop": query(conn, log["slot_count"])[0][0]},
    }


def main() -> int:
    mutate = "--mutate" in sys.argv
    out = ROOT / "results" / "batch5" / "mutant-methods.json" if mutate else OUT
    try:
        subprocess.run(
            [*COMPOSE, "up", "--detach", "--wait", "--wait-timeout", "180", "cdc-postgres"],
            check=True,
        )
        with psycopg.connect(**CONNECT, autocommit=True) as conn:
            version = query(conn, "SHOW server_version")[0][0].split()[0]
            result = capture(conn, mutate)
    except (OSError, subprocess.CalledProcessError, psycopg.Error) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    finally:
        subprocess.run([*COMPOSE, "down", "--volumes"], check=False)
    head = {"server_version": version, "captured_at": datetime.now(UTC).isoformat("T", "seconds")}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(head | result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} (PostgreSQL {version})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
