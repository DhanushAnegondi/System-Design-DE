"""M7 physical layout: the seed rule, the plan reader and the loader of claim 13."""

import re
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "modeling" / "layout"
LAYOUTS = ("plain", "monthly", "monthly_indexed")
QUERIES = ("W1", "W2", "W2f", "W2d", "W3", "W4")
L = pg.steps(SQL / "queries" / "loader.sql")
Row = dict[str, Any]


def rides() -> list[Row]:
    """360 rides by a fixed rule: 30 a month in 2026, in start-time order."""
    out: list[Row] = []
    for i in range(360):
        month, k = i // 30 + 1, i % 30 + 1
        started = datetime(2026, month, (k - 1) % 28 + 1, 8, k)
        out.append(
            {
                "ride_id": f"r{i + 1:03d}",
                "version": 1,
                "member_key": i % 36 + 1,
                "station_key": i % 8 + 1,
                "date_key": started.date(),
                "started_at": started.isoformat(sep=" "),
                "fare": Decimal("2.00") + Decimal("0.50") * (i % 5),
            }
        )
    return sorted(out, key=lambda r: r["started_at"])


def tables() -> dict[str, list[Row]]:
    plans = {"annual": range(1, 19), "monthly": range(19, 31), "casual": range(31, 37)}
    seeded = rides()
    # Every day of 2026, so a date join never drops a ride.
    days = [date.fromordinal(date(2026, 1, 1).toordinal() + n) for n in range(365)]
    return {
        "dim_station": [{"station_key": n, "station_name": f"ST-0{n}"} for n in range(1, 9)],
        "dim_member": [{"member_key": m, "plan": p} for p, ms in plans.items() for m in ms],
        "dim_date": [{"date_key": d, "month": f"{d:%Y-%m}"} for d in days],
        "ride": seeded,
    }


def read_plan(lines: list[str]) -> Row:
    """What a plan names. The first Buffers line is the top node's, which includes its children."""
    named: set[str] = set()
    skipped: set[str] = set()
    for line in lines:
        found = re.findall(r"fct_ride_(2026_\d\d)", line)
        named.update(found)
        if "(never executed)" in line:
            skipped.update(found)
    top = next((line for line in lines if "Buffers: shared" in line), "")
    return {
        "partitions": sorted(named),
        "never_executed": sorted(skipped),
        "buffers": sum(int(n) for n in re.findall(r"(?:hit|read)=(\d+)", top)),
    }


def apply(conn: pg.Conn, message: Row, upsert: str, fail: bool = False) -> str:
    """One message in one transaction. `upsert` is the key statement; the mutation changes it."""
    deleted = message.get("is_deleted", False)
    params = {"is_deleted": deleted} | message
    try:
        with conn.transaction():
            if pg.query(conn, upsert, params):
                pg.query(conn, L["delete_old"], params)
                if not deleted:
                    pg.query(conn, L["insert_ride"], params)
                if fail:
                    raise pg.Crash
                return "written"
            version, was_deleted = pg.query(conn, L["read_key"], params)[0]
            if message["version"] < version:
                return "stale"
            if deleted or was_deleted:
                return "duplicate" if deleted and was_deleted else "conflict"
            stored = conn.execute(L["read_ride"], params).fetchone()  # type: ignore[arg-type]
            sent = (
                message["member_key"],
                message["station_key"],
                datetime.fromisoformat(message["started_at"]),
                Decimal(message["fare"]),
            )
            return "duplicate" if stored == sent else "conflict"
    except pg.Crash:
        return "rolled back"


def messages() -> list[tuple[str, Row]]:
    """The capture plan's loader steps on one clean ride ID."""
    june = {
        "ride_id": "r900",
        "version": 1,
        "member_key": 7,
        "station_key": 3,
        "started_at": "2026-06-30 23:55:00",
        "fare": "3.00",
    }
    july = june | {"version": 2, "started_at": "2026-07-01 00:05:00"}
    gone = {"ride_id": "r900", "version": 3, "is_deleted": True}
    return [
        ("v1", june),
        ("v2_moves_to_july", july),
        ("v2_again", july),
        ("v2_other_fare", july | {"fare": "9.00"}),
        ("v1_old", june),
        ("v3_delete", gone),
        ("v2_after_delete", july),
        ("v4_rolled_back", july | {"version": 4}),
    ]


def estimate() -> dict[str, int]:
    """Assumed: 1,000,000 rides a day, 200 bytes a row, 500 stations."""
    per_day = 1_000_000 * 200
    return {
        "bytes_a_day": per_day,
        "bytes_a_30_day_month": per_day * 30,
        "bytes_a_year": per_day * 365,
        "daily_station_partitions_a_year": 500 * 365,
        "bytes_a_daily_station_partition": per_day // 500,
    }
