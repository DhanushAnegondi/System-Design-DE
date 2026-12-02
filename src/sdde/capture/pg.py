"""Replay the orders history into Postgres and capture the load extracts and the source truth.

The source's trigger writes updated_at. During replay its clock is the history's change time,
set per transaction (sql/source/002_trigger_updated_at.sql).
"""

import csv
import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import psycopg
import yaml

SQL = Path(__file__).resolve().parents[3] / "sql" / "source"
# data/orders/DEFECTS.md "Load windows": id, from, to, whether the overlap applies.
LOADS = (
    ("load_0001", "2026-11-23T00:00:00Z", "2026-11-24T00:00:00Z", False),
    ("load_0002", "2026-11-24T00:00:00Z", "2026-11-24T01:00:00Z", False),
    ("load_0003", "2026-11-24T01:00:00Z", "2026-11-24T02:00:00Z", True),
)
# DQ-5: the load_0003 extract is retried and this order's row is appended a second time.
RETRY_LOAD, RETRY_ORDER = "load_0003", "ord_5012"
ORDER_COLUMNS = (
    "order_id",
    "customer_id",
    "sku",
    "quantity",
    "unit_price",
    "amount",
    "currency",
)


class InputError(Exception):
    """The assumptions file or the generated data is missing or invalid."""


class CaptureError(Exception):
    """The replay did not produce what the history says it must."""


@dataclass(frozen=True, slots=True)
class Change:
    order_id: str
    seq: int
    status: str
    changed_at: datetime
    applied_after_load: str


@dataclass(frozen=True, slots=True)
class History:
    customers: bytes
    products: bytes
    orders: dict[str, dict[str, str]]
    changes: list[Change]


def load_overlap(path: Path) -> int:
    try:
        value = yaml.safe_load(path.read_text(encoding="utf-8"))["loads"]["overlap_minutes"]
    except (OSError, yaml.YAMLError, ValueError, KeyError, TypeError) as exc:
        raise InputError(f"no loads.overlap_minutes in {path}: {exc!r}") from exc
    if type(value) is not int or value < 0:
        raise InputError(f"loads.overlap_minutes in {path} must be an integer of 0 or more")
    return value


def read_history(generated: Path) -> History:
    def rows(name: str) -> list[dict[str, str]]:
        with (generated / name).open(encoding="utf-8", newline="") as handle:
            return list(csv.DictReader(handle))

    try:
        orders = {row["order_id"]: row for row in rows("orders.csv")}
        for order in orders.values():
            _ = [order[column] for column in (*ORDER_COLUMNS, "placed_at")]
        changes = [
            Change(
                row["order_id"],
                int(row["seq"]),
                row["status"],
                datetime.fromisoformat(row["changed_at"]),
                row["applied_after_load"],
            )
            for row in rows("order_changes.csv")
        ]
        for change in changes:
            if change.order_id not in orders:
                raise ValueError(f"change for unknown order {change.order_id}")
            if change.applied_after_load not in ("", *(load[0] for load in LOADS)):
                raise ValueError(f"unknown load {change.applied_after_load}")
        return History(
            (generated / "customers.csv").read_bytes(),
            (generated / "products.csv").read_bytes(),
            orders,
            changes,
        )
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise InputError(f"bad generated data in {generated}: {exc!r}") from exc


def connect(port: int) -> psycopg.Connection[tuple[Any, ...]]:
    # RawCursor: the SQL files use Postgres' own $1 placeholders.
    return psycopg.connect(
        host="127.0.0.1",
        port=port,
        user="sdde",
        dbname="sdde",
        connect_timeout=5,
        autocommit=True,
        options="-c timezone=UTC -c datestyle=ISO",
        cursor_factory=psycopg.RawCursor,
    )


def capture(
    conn: psycopg.Connection[tuple[Any, ...]], history: History, overlap_minutes: int
) -> dict[str, bytes]:
    """Return the captured files by path relative to the capture directory."""

    def run(name: str, params: Sequence[str] | None = None) -> psycopg.Cursor[tuple[Any, ...]]:
        return conn.execute((SQL / name).read_bytes(), params)

    def copy_in(name: str, data: bytes) -> None:
        with conn.cursor() as cursor, cursor.copy((SQL / name).read_bytes()) as copy:
            copy.write(data)

    def copy_out(name: str) -> bytes:
        with conn.cursor() as cursor, cursor.copy((SQL / name).read_bytes()) as copy:
            return b"".join(bytes(block) for block in copy)

    with conn.transaction():
        run("001_schema.sql")
        run("002_trigger_updated_at.sql")
        copy_in("003_load_customers.sql", history.customers)
        copy_in("004_load_products.sql", history.products)
    version = run("005_server_version.sql").fetchall()[0][0]

    files: dict[str, bytes] = {}
    pending = sorted(history.changes, key=lambda c: (c.changed_at, c.order_id, c.seq))
    watermark: str | None = None
    for load_id, start, end, overlapped in LOADS:
        boundary = datetime.fromisoformat(end)
        # A held change (DQ-2) becomes due only once the load it names has run.
        due = [c for c in pending if c.changed_at < boundary and c.applied_after_load < load_id]
        applied = set(due)
        pending = [c for c in pending if c not in applied]
        for change in due:
            with conn.transaction():
                run("006_set_sim_clock.sql", (change.changed_at.isoformat(),))
                if change.seq == 1:
                    order = history.orders[change.order_id]
                    values = [order[column] for column in ORDER_COLUMNS]
                    run("007_insert_order.sql", (*values, change.status, order["placed_at"]))
                elif run("008_update_status.sql", (change.order_id, change.status)).rowcount != 1:
                    raise CaptureError(f"{change.order_id} seq {change.seq}: no row to update")

        overlap = overlap_minutes if overlapped else 0
        since = datetime.fromisoformat(start) - timedelta(minutes=overlap)
        window_from = since.strftime("%Y-%m-%dT%H:%M:%SZ")
        run("009_set_window.sql", (window_from, end))
        extract = copy_out("010_extract_window.sql")
        retried = None
        if load_id == RETRY_LOAD:
            prefix = f"{RETRY_ORDER},".encode()
            rows = [line for line in extract.splitlines(keepends=True) if line.startswith(prefix)]
            if len(rows) != 1:
                raise CaptureError(f"{load_id}: expected one {RETRY_ORDER} row, got {len(rows)}")
            extract += rows[0]
            retried = RETRY_ORDER
        meta = {
            "load_id": load_id,
            "window": {"from": window_from, "to": end},
            "overlap_minutes": overlap,
            "row_count": extract.count(b"\n") - 1,
            "watermark_before": watermark,
            "watermark_after": end,
            "planted_retry": retried,
            "postgres_version": version,
            "extract_sql": "sql/source/010_extract_window.sql",
        }
        files[f"extract/{load_id}.csv"] = extract
        files[f"extract/{load_id}.meta.json"] = (json.dumps(meta, indent=2) + "\n").encode()
        files[f"source/after_{load_id}.csv"] = copy_out("011_snapshot_source.sql")
        watermark = end
    return files
