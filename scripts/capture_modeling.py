"""Seed the U1 bike-share model, run its queries and traps on PostgreSQL 16 and capture the results.

`uv run python scripts/capture_modeling.py` writes sql/modeling/bike-share/002_seed.sql (fixed seed)
and data/modeling/bike-share/captured/capture.json. Needs Docker; stops the container when done.
"""

import json
import random
import subprocess
import sys
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any, LiteralString, cast

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "sql" / "modeling" / "bike-share"
OUT = ROOT / "data" / "modeling" / "bike-share" / "captured" / "capture.json"
COMPOSE = ["docker", "compose", "--file", str(SQL / "compose.yml")]
PORT = 55436

Rows = dict[str, list[dict[str, Any]]]

OPEN_END = datetime(9999, 12, 31)
FIRST_DAY = datetime(2026, 9, 1)
DAYS = 30
STATIONS = [
    "Harbor Gate",
    "Mill Square",
    "North Library",
    "Orchard Road",
    "Central Depot",
    "Lakeside Park",
    "East Market",
    "Hill Crossing",
]
RATE_PER_MIN = {"casual": "0.20", "monthly": "0.08", "annual": "0.05"}
PLAN_FEE = {"monthly": "9.00", "annual": "90.00"}
# One zone per entry of STATIONS, and the van depot that serves each zone.
ZONES = [
    "Harbour",
    "Old town",
    "Old town",
    "Hillside",
    "Old town",
    "Hillside",
    "Harbour",
    "Hillside",
]
DEPOTS = {"Harbour": "Quay depot", "Old town": "Central depot", "Hillside": "Upper depot"}
METHODS = [("CARD", "Bank card"), ("WALLET", "Phone wallet"), ("DEBIT", "Direct debit")]
# code, name, category, days between checks of that category, unit cost
PARTS = [
    ("BR-PAD", "Brake pad", "Brakes", 30, "4.50"),
    ("BR-CBL", "Brake cable", "Brakes", 30, "3.20"),
    ("WH-TYR", "Tyre", "Wheels", 14, "18.00"),
    ("WH-TUB", "Inner tube", "Wheels", 14, "5.40"),
    ("DR-CHN", "Chain", "Drivetrain", 60, "11.90"),
    ("EL-LMP", "Front lamp", "Electrics", 90, "9.75"),
]
SENSOR_NIGHTS = 14

MODULES = [
    {"id": "billing", "name": "Billing", "blurb": "How riders pay and what plan fees bring in."},
    {"id": "maintenance", "name": "Maintenance", "blurb": "The parts fitted during repairs."},
    {"id": "docks", "name": "Dock sensors", "blurb": "Bikes waiting at each station every night."},
]
# table -> label, kind, module
TABLES: dict[str, tuple[str, str, str | None]] = {
    "dim_date": ("Date", "Dimension", None),
    "dim_station": ("Station", "Dimension", None),
    "dim_member": ("Member", "Dimension", None),
    "dim_bike": ("Bike", "Dimension", None),
    "dim_payment_method": ("Payment method", "Dimension", "billing"),
    "fct_ride": ("Ride", "Transaction fact", None),
    "fct_bike_repair": ("Bike repair", "Accumulating snapshot", None),
    "fct_charge": ("Plan charge", "Transaction fact", "billing"),
    "dim_part": ("Part", "Dimension", "maintenance"),
    "fct_part_used": ("Part used", "Transaction fact", "maintenance"),
    "fct_station_day": ("Station day", "Periodic snapshot", "docks"),
}
SNOWFLAKE: dict[str, tuple[str, str, str | None]] = {
    "dim_station": TABLES["dim_station"],
    "dim_zone": ("Zone", "Outrigger", None),
    "dim_part": TABLES["dim_part"],
    "dim_part_category": ("Part category", "Outrigger", "maintenance"),
}
# Columns a module adds to a core table.
COLUMN_MODULES = {("fct_ride", "payment_method_key"): "billing"}


def _versions(
    items: list[dict[str, Any]], natural: str, column: str, changes: dict[str, tuple[Any, datetime]]
) -> list[dict[str, Any]]:
    """SCD2 rows: one per item, two for an item with a change."""
    out: list[dict[str, Any]] = []
    for item in items:
        start = item["valid_from"]
        base = {k: v for k, v in item.items() if k != "valid_from"}
        value, at = changes.get(item[natural], (None, OPEN_END))
        current = at == OPEN_END
        out.append(base | {"valid_from": start, "valid_to": at, "is_current": current})
        if not current:
            out.append(
                base | {column: value, "valid_from": at, "valid_to": OPEN_END, "is_current": True}
            )
    return out


def _key_at(
    versions: list[dict[str, Any]], key: str, natural: str, value: str, when: datetime
) -> dict[str, Any]:
    """The dimension version of `value` in force at `when`."""
    return next(
        v for v in versions if v[natural] == value and v["valid_from"] <= when < v["valid_to"]
    )


def build_rows(seed: int = 20261126) -> Rows:
    rng = random.Random(seed)
    day = timedelta(days=1)
    dates = [
        {
            "date_key": int(d.strftime("%Y%m%d")),
            "full_date": d.date(),
            "day_name": d.strftime("%A"),
            "is_weekend": d.weekday() >= 5,
        }
        for d in (FIRST_DAY + i * day for i in range(DAYS))
    ]

    stations: list[dict[str, Any]] = [
        {
            "station_id": f"ST-{i:02d}",
            "station_name": name,
            "capacity": rng.choice([12, 16, 20, 24]),
            "zone_name": ZONES[i - 1],
            "depot_name": DEPOTS[ZONES[i - 1]],
            "valid_from": datetime(2026, 1, 1),
        }
        for i, name in enumerate(STATIONS, 1)
    ]
    station_changes = {
        s["station_id"]: (
            s["capacity"] + rng.choice([4, 8]),
            FIRST_DAY + rng.randrange(5, 25) * day,
        )
        for s in rng.sample(stations, 4)
    }
    dim_station: list[dict[str, Any]] = [
        {"station_key": k} | v
        for k, v in enumerate(_versions(stations, "station_id", "capacity", station_changes), 1)
    ]

    members: list[dict[str, Any]] = []
    for i in range(1, 31):
        joined = date(2026, 1, 1) + timedelta(days=rng.randrange(220))
        members.append(
            {
                "member_id": f"M-{1000 + i}",
                "signup_date": joined,
                "plan": rng.choice(list(RATE_PER_MIN)),
                "valid_from": datetime.combine(joined, datetime.min.time()),
            }
        )
    member_changes = {
        m["member_id"]: (
            rng.choice([p for p in RATE_PER_MIN if p != m["plan"]]),
            FIRST_DAY + rng.randrange(8, 22) * day,
        )
        for m in rng.sample(members, 8)
    }
    dim_member: list[dict[str, Any]] = [
        {"member_key": k} | v
        for k, v in enumerate(_versions(members, "member_id", "plan", member_changes), 1)
    ]

    dim_bike: list[dict[str, Any]] = [
        {"bike_key": i, "bike_id": f"BK-{i:03d}", "bike_type": rng.choice(["classic", "electric"])}
        for i in range(1, 26)
    ]

    def moment() -> datetime:
        return FIRST_DAY + timedelta(
            days=rng.randrange(DAYS), hours=rng.randrange(6, 22), minutes=rng.randrange(60)
        )

    # One timeline of ride and repair events, so a bike starts where its last ride left it.
    events = sorted(
        [(moment(), "ride") for _ in range(180)] + [(moment(), "repair") for _ in range(15)]
    )
    station_ids = [s["station_id"] for s in stations]
    location = {b["bike_key"]: rng.choice(station_ids) for b in dim_bike}
    first_dock = dict(location)
    bike_free = {b["bike_key"]: FIRST_DAY for b in dim_bike}
    member_free = {m["member_id"]: FIRST_DAY for m in members}
    rides: list[dict[str, Any]] = []
    repairs: list[dict[str, Any]] = []
    window_end = FIRST_DAY + DAYS * day

    def station_key(station_id: str, when: datetime) -> int:
        return _key_at(dim_station, "station_key", "station_id", station_id, when)["station_key"]

    for when, kind in events:
        bike = rng.choice([b for b, free in bike_free.items() if free <= when])
        if kind == "repair":
            picked = when + timedelta(hours=rng.randrange(2, 20))
            fixed = picked + timedelta(hours=rng.randrange(3, 48))
            returned = fixed + timedelta(hours=rng.randrange(2, 20))
            # A milestone after the window has not happened yet: NULL.
            stamps = [t if t < window_end else None for t in (picked, fixed, returned)]
            bike_free[bike] = stamps[2] or OPEN_END
            repairs.append(
                {
                    "repair_id": f"RP-{len(repairs) + 1:03d}",
                    "bike_key": bike,
                    "station_key": station_key(location[bike], when),
                    "reported_at": when,
                    "picked_up_at": stamps[0],
                    "repaired_at": stamps[1],
                    "returned_at": stamps[2],
                }
            )
            continue
        member = rng.choice([m for m, free in member_free.items() if free <= when])
        minutes = rng.randrange(4, 46)
        end = when + timedelta(minutes=minutes)
        version = _key_at(dim_member, "member_key", "member_id", member, when)
        start_id, end_id = location[bike], rng.choice(station_ids)
        rides.append(
            {
                "ride_id": f"R-{len(rides) + 1:04d}",
                "start_date_key": int(when.strftime("%Y%m%d")),
                "member_key": version["member_key"],
                "bike_key": bike,
                "start_station_key": station_key(start_id, when),
                "end_station_key": station_key(end_id, end),
                "started_at": when,
                "ended_at": end,
                "duration_min": minutes,
                "fare_amount": Decimal("0.50") + minutes * Decimal(RATE_PER_MIN[version["plan"]]),
                "currency": "EUR",
            }
        )
        location[bike] = end_id
        bike_free[bike] = member_free[member] = end

    # The modules draw from their own generator, so adding them leaves the core rows as they were.
    extra = random.Random(seed + 1)
    dim_payment_method = [
        {"payment_method_key": k, "method_code": code, "method_name": name}
        for k, (code, name) in enumerate(METHODS, 1)
    ]
    pays_with = {m["member_id"]: extra.randrange(1, len(METHODS) + 1) for m in members}
    member_of = {v["member_key"]: v["member_id"] for v in dim_member}
    for ride in rides:
        ride["payment_method_key"] = pays_with[member_of[ride["member_key"]]]

    # A monthly fee falls on the signup day of the month, an annual one on the day of the move.
    due: list[tuple[datetime, dict[str, Any]]] = []
    for v in dim_member:
        if v["plan"] == "monthly":
            when = FIRST_DAY.replace(day=min(v["signup_date"].day, DAYS))
        elif v["plan"] == "annual":
            when = v["valid_from"]
        else:
            continue
        if FIRST_DAY <= when < window_end and v["valid_from"] <= when < v["valid_to"]:
            due.append((when, v))
    due.sort(key=lambda d: (d[0], d[1]["member_key"]))
    refunded = set(extra.sample(range(len(due)), 4))
    charges = [
        {
            "charge_id": f"CH-{i + 1:03d}",
            "member_key": v["member_key"],
            "charge_date_key": int(when.strftime("%Y%m%d")),
            "payment_method_key": pays_with[v["member_id"]],
            "amount_eur": Decimal(PLAN_FEE[v["plan"]]),
            "refunded_eur": Decimal(PLAN_FEE[v["plan"]]) / 2 if i in refunded else None,
        }
        for i, (when, v) in enumerate(due)
    ]

    dim_part = [
        {
            "part_key": k,
            "part_code": code,
            "part_name": name,
            "category_name": category,
            "check_every_days": every,
            "unit_cost_eur": Decimal(cost),
        }
        for k, (code, name, category, every, cost) in enumerate(PARTS, 1)
    ]
    used: list[dict[str, Any]] = []
    for repair in repairs:
        if repair["repaired_at"] is None:
            continue
        for part in extra.sample(dim_part, extra.randrange(1, 4)):
            quantity = extra.choice([1, 1, 2])
            used.append(
                {
                    "part_use_id": f"PU-{len(used) + 1:03d}",
                    "repair_id": repair["repair_id"],
                    "bike_key": repair["bike_key"],
                    "part_key": part["part_key"],
                    "used_date_key": int(repair["repaired_at"].strftime("%Y%m%d")),
                    "quantity": quantity,
                    "cost_eur": quantity * part["unit_cost_eur"],
                }
            )

    # A bike at midnight is nowhere while on a ride or in repair, else where it last stopped.
    trips: dict[int, list[tuple[datetime, datetime, str]]] = {b["bike_key"]: [] for b in dim_bike}
    station_of = {v["station_key"]: v["station_id"] for v in dim_station}
    for r in rides:
        trips[r["bike_key"]].append(
            (r["started_at"], r["ended_at"], station_of[r["end_station_key"]])
        )
    for r in repairs:
        back = r["returned_at"] or OPEN_END
        trips[r["bike_key"]].append((r["reported_at"], back, station_of[r["station_key"]]))

    def docked_at(bike: int, midnight: datetime) -> str | None:
        here = first_dock[bike]
        for start, end, stop in sorted(trips[bike]):
            if start >= midnight:
                break
            if end > midnight:
                return None
            here = stop
        return here

    nights: list[dict[str, Any]] = []
    for night in (FIRST_DAY + i * day for i in range(DAYS - SENSOR_NIGHTS, DAYS)):
        midnight = night + day
        docked = [docked_at(b["bike_key"], midnight) for b in dim_bike]
        nights += [
            {
                "date_key": int(night.strftime("%Y%m%d")),
                "station_key": station_key(station_id, midnight - timedelta(minutes=1)),
                "bikes_available": docked.count(station_id),
            }
            for station_id in station_ids
        ]

    return {
        "dim_date": dates,
        "dim_station": dim_station,
        "dim_member": dim_member,
        "dim_bike": dim_bike,
        "dim_payment_method": dim_payment_method,
        "fct_ride": rides,
        "fct_bike_repair": repairs,
        "fct_charge": charges,
        "dim_part": dim_part,
        "fct_part_used": used,
        "fct_station_day": nights,
    }


def _literal(value: Any) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int | Decimal):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def seed_sql(rows: Rows) -> str:
    parts = ["-- Written by scripts/capture_modeling.py (fixed seed). Do not edit by hand."]
    for table, records in rows.items():
        values = ",\n".join(
            "    (" + ", ".join(_literal(v) for v in r.values()) + ")" for r in records
        )
        parts.append(f"INSERT INTO bikeshare.{table} ({', '.join(records[0])})\nVALUES\n{values};")
    return "\n\n".join(parts) + "\n"


def _query(
    conn: psycopg.Connection, statement: str | sql.Composed
) -> tuple[list[str], list[list[Any]]]:
    if isinstance(statement, str):
        cur = conn.execute(cast("LiteralString", statement))  # a committed .sql file
    else:
        cur = conn.execute(statement)
    assert cur.description
    rows = [[str(v) if isinstance(v, Decimal | date) else v for v in row] for row in cur.fetchall()]
    return [c.name for c in cur.description], rows


def _table(
    conn: psycopg.Connection, schema: str, table: str, meta: tuple[str, str, str | None]
) -> dict[str, Any]:
    """Grain, columns (type, keys, SCD type), row count and five rows, read from the server.

    A column comment is "SCD <type>", "NK" (natural key) or "DD" (degenerate dimension).
    """
    name = f"{schema}.{table}"
    columns = conn.execute(
        """
        SELECT a.attname, format_type(a.atttypid, a.atttypmod), NOT a.attnotnull,
               col_description(a.attrelid, a.attnum),
               array(SELECT CASE c.contype WHEN 'p' THEN 'PK' ELSE 'FK' END
                     FROM pg_constraint c
                     WHERE c.conrelid = a.attrelid AND c.contype IN ('p', 'f')
                       AND a.attnum = ANY (c.conkey)
                     ORDER BY 1 DESC),
               (SELECT c.confrelid::regclass::text FROM pg_constraint c
                WHERE c.conrelid = a.attrelid AND c.contype = 'f' AND a.attnum = ANY (c.conkey))
        FROM pg_attribute a
        WHERE a.attrelid = %s::regclass AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY a.attnum
        """,
        (name,),
    ).fetchall()
    grain = conn.execute("SELECT obj_description(%s::regclass)", (name,)).fetchone()
    ident = sql.Identifier(schema, table)
    count = conn.execute(sql.SQL("SELECT count(*) FROM {}").format(ident)).fetchone()
    assert grain and count
    _, sample = _query(conn, sql.SQL("SELECT * FROM {} ORDER BY 1, 2 LIMIT 5").format(ident))
    label, kind, module = meta
    return {
        "label": label,
        "kind": kind,
        "module": module,
        "grain": grain[0],
        "columns": [
            {
                "name": column,
                "type": type_,
                "nullable": nullable,
                "scd": comment.removeprefix("SCD ") if (comment or "").startswith("SCD ") else None,
                "keys": keys + ([comment] if comment in ("NK", "DD") else []),
                "references": references.split(".")[-1] if references else None,
                "module": COLUMN_MODULES.get((table, column)),
            }
            for column, type_, nullable, comment, keys, references in columns
        ],
        "row_count": count[0],
        "sample_rows": sample,
    }


def _run(conn: psycopg.Connection, text: str) -> dict[str, Any]:
    """The rows of one query file and the server's own execution time for it."""
    columns, rows = _query(conn, text)
    plan = conn.execute(cast("LiteralString", "EXPLAIN (ANALYZE, FORMAT JSON) " + text)).fetchone()
    assert plan
    return {
        "sql": text,
        "columns": columns,
        "rows": rows,
        "row_count": len(rows),
        "elapsed_ms": plan[0][0]["Execution Time"],
    }


def capture(conn: psycopg.Connection, tables: list[str]) -> dict[str, Any]:
    for name in ("001_schema.sql", "002_seed.sql", "003_snowflake.sql"):
        conn.execute(cast("LiteralString", (SQL / name).read_text(encoding="utf-8")))
    conn.execute("ANALYZE")
    version = conn.execute("SHOW server_version").fetchone()
    assert version
    notes = json.loads((SQL / "notes.json").read_text(encoding="utf-8"))
    queries: list[dict[str, Any]] = []
    for path in sorted((SQL / "queries").glob("*.sql")):
        text = path.read_text(encoding="utf-8")
        question, reader = (line.split(": ", 1)[1] for line in text.splitlines()[:2])
        entry = {"id": path.stem, "question": question, "reader": reader} | _run(conn, text)
        if path.stem in notes:
            entry["notes"] = notes[path.stem]
        queries.append(entry)
    return {
        "server_version": version[0],
        "captured_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "modules": MODULES,
        "tables": {t: _table(conn, "bikeshare", t, TABLES[t]) for t in tables},
        "snowflake": {
            "tables": {t: _table(conn, "bikeshare_snow", t, m) for t, m in SNOWFLAKE.items()}
        },
        "queries": queries,
    }


def main() -> int:
    rows = build_rows()
    (SQL / "002_seed.sql").write_text(seed_sql(rows), encoding="utf-8", newline="\n")
    try:
        subprocess.run([*COMPOSE, "up", "--detach", "--wait", "--wait-timeout", "120"], check=True)
        with psycopg.connect(
            host="127.0.0.1", port=PORT, user="sdde", dbname="sdde", autocommit=True
        ) as conn:
            result = capture(conn, list(rows))
    except (OSError, subprocess.CalledProcessError, psycopg.Error) as exc:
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
