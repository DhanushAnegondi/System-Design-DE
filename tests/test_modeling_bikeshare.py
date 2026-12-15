"""U1 bike-share model: seed validity (generator) and the committed Postgres capture."""

import importlib.util
import json
from collections import Counter
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from itertools import pairwise
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "sql" / "modeling" / "bike-share"
CAPTURE = ROOT / "data" / "modeling" / "bike-share" / "captured" / "capture.json"
KEYS = {
    "dim_date": "date_key",
    "dim_station": "station_key",
    "dim_member": "member_key",
    "dim_bike": "bike_key",
    "fct_ride": "ride_id",
    "fct_bike_repair": "repair_id",
    "dim_payment_method": "payment_method_key",
    "fct_charge": "charge_id",
    "dim_part": "part_key",
    "fct_part_used": "part_use_id",
}


def load() -> Any:
    spec = importlib.util.spec_from_file_location(
        "capture_modeling", ROOT / "scripts" / "capture_modeling.py"
    )
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def gen() -> Any:
    return load()


@pytest.fixture(scope="module")
def rows(gen: Any) -> dict[str, list[dict[str, Any]]]:
    return gen.build_rows()


@pytest.fixture(scope="module")
def capture() -> Any:
    return json.loads(CAPTURE.read_text(encoding="utf-8"))


def test_seed_is_deterministic_and_committed(gen: Any) -> None:
    sql = gen.seed_sql(gen.build_rows())
    assert sql == gen.seed_sql(gen.build_rows())
    assert (SQL / "002_seed.sql").read_text(encoding="utf-8") == sql


def test_row_counts_and_unique_keys(rows: Any) -> None:
    assert {t: len(r) for t, r in rows.items()} == {
        "dim_date": 30,
        "dim_station": 12,
        "dim_member": 38,
        "dim_bike": 25,
        "fct_ride": 180,
        "fct_bike_repair": 15,
        "dim_payment_method": 3,
        "fct_charge": len(rows["fct_charge"]),
        "dim_part": 6,
        "fct_part_used": len(rows["fct_part_used"]),
        "fct_station_day": 8 * 14,
    }
    assert 300 <= sum(len(r) for r in rows.values()) <= 600
    nights = {(r["date_key"], r["station_key"]) for r in rows["fct_station_day"]}
    assert len(nights) == len(rows["fct_station_day"])
    for table, key in KEYS.items():
        assert len({r[key] for r in rows[table]}) == len(rows[table]), table


@pytest.mark.parametrize(
    ("table", "natural", "tracked"),
    [("dim_station", "station_id", "capacity"), ("dim_member", "member_id", "plan")],
)
def test_scd2_versions_are_contiguous(rows: Any, table: str, natural: str, tracked: str) -> None:
    by_id: dict[str, list[Any]] = {}
    for r in rows[table]:
        by_id.setdefault(r[natural], []).append(r)
    assert any(len(v) > 1 for v in by_id.values())
    for versions in by_id.values():
        versions.sort(key=lambda r: r["valid_from"])
        assert [r["is_current"] for r in versions] == [False] * (len(versions) - 1) + [True]
        assert str(versions[-1]["valid_to"]).startswith("9999-12-31")
        for old, new in pairwise(versions):
            assert old["valid_to"] == new["valid_from"]
            assert old[tracked] != new[tracked]


def test_rides_point_at_the_version_valid_at_start(rows: Any) -> None:
    stations = {r["station_key"]: r for r in rows["dim_station"]}
    members = {r["member_key"]: r for r in rows["dim_member"]}
    bikes = {r["bike_key"] for r in rows["dim_bike"]}
    dates = {r["date_key"] for r in rows["dim_date"]}
    for ride in rows["fct_ride"]:
        at = ride["started_at"]
        for version in (
            stations[ride["start_station_key"]],
            members[ride["member_key"]],
        ):
            assert version["valid_from"] <= at < version["valid_to"], ride["ride_id"]
        end = stations[ride["end_station_key"]]
        assert end["valid_from"] <= ride["ended_at"] < end["valid_to"], ride["ride_id"]
        assert ride["bike_key"] in bikes and ride["start_date_key"] in dates
        assert ride["start_date_key"] == int(at.strftime("%Y%m%d"))
        minutes = (ride["ended_at"] - at).total_seconds() / 60
        assert ride["duration_min"] == minutes > 0
        assert ride["fare_amount"] > 0 and ride["currency"] == "EUR"


def test_bikes_move_consistently_and_do_not_ride_while_in_repair(rows: Any) -> None:
    station = {r["station_key"]: r["station_id"] for r in rows["dim_station"]}
    events: dict[int, list[tuple[Any, Any, str, str]]] = {}
    for r in rows["fct_ride"]:
        events.setdefault(r["bike_key"], []).append(
            (
                r["started_at"],
                r["ended_at"],
                station[r["start_station_key"]],
                station[r["end_station_key"]],
            )
        )
    for r in rows["fct_bike_repair"]:
        here = station[r["station_key"]]
        stamps = [r[c] for c in ("reported_at", "picked_up_at", "repaired_at", "returned_at")]
        done = [s for s in stamps if s is not None]
        assert done == sorted(done) and stamps[: len(done)] == done
        end = r["returned_at"] or r["reported_at"].replace(year=9999)
        events.setdefault(r["bike_key"], []).append((r["reported_at"], end, here, here))
    for bike_events in events.values():
        bike_events.sort()
        for before, after in pairwise(bike_events):
            assert before[1] <= after[0]
            assert before[3] == after[2]
    assert any(r["returned_at"] is None for r in rows["fct_bike_repair"])


def test_members_do_not_ride_twice_at_once(rows: Any) -> None:
    member = {r["member_key"]: r["member_id"] for r in rows["dim_member"]}
    spans: dict[str, list[tuple[Any, Any]]] = {}
    for r in rows["fct_ride"]:
        spans.setdefault(member[r["member_key"]], []).append((r["started_at"], r["ended_at"]))
    for s in spans.values():
        s.sort()
        assert all(a[1] <= b[0] for a, b in pairwise(s))


def test_every_query_names_its_question_and_reader() -> None:
    files = sorted((SQL / "queries").glob("q*.sql"))
    assert 5 <= len(files) <= 10
    broken = sorted((SQL / "queries").glob("broken_*.sql"))
    assert [p.stem for p in broken] == [f"broken_{p.stem}" for p in files]
    for path in [*files, *broken]:
        first, second = path.read_text(encoding="utf-8").splitlines()[:2]
        assert first.startswith("-- question: ") and second.startswith("-- reader: "), path.name


def test_capture_is_postgres_16_and_matches_the_seed(capture: Any, rows: Any) -> None:
    assert capture["server_version"].startswith("16.")
    assert capture["captured_at"]
    for table, seeded in rows.items():
        got = capture["tables"][table]
        assert got["row_count"] == len(seeded)
        assert got["grain"] if table.startswith("fct_") else True
        assert 1 <= len(got["sample_rows"]) <= 5
    scd = {c["name"]: c["scd"] for c in capture["tables"]["dim_station"]["columns"]}
    assert scd["capacity"] == "2" and scd["station_name"] == "1"
    keys = {c["name"]: c["keys"] for c in capture["tables"]["fct_ride"]["columns"]}
    assert keys["ride_id"] == ["PK"] and keys["member_key"] == ["FK"]


def test_capture_holds_every_query_with_rows(capture: Any) -> None:
    names = sorted(p.stem for p in (SQL / "queries").glob("*.sql"))
    assert sorted(q["id"] for q in capture["queries"]) == names
    for q in capture["queries"]:
        assert q["row_count"] == len(q["rows"]) > 0, q["id"]
        text = (SQL / "queries" / f"{q['id']}.sql").read_text(encoding="utf-8")
        assert q["sql"] == text, f"stale capture for {q['id']}"


def test_broken_join_double_counts_and_the_right_one_does_not(capture: Any, rows: Any) -> None:
    """Expected totals come from the seed rows, not from SQL."""
    station = {r["station_key"]: r["station_id"] for r in rows["dim_station"]}
    versions = Counter(station.values())
    right: dict[str, Decimal] = {}
    wrong: dict[str, Decimal] = {}
    for ride in rows["fct_ride"]:
        sid = station[ride["start_station_key"]]
        right[sid] = right.get(sid, Decimal(0)) + ride["fare_amount"]
        wrong[sid] = wrong.get(sid, Decimal(0)) + ride["fare_amount"] * versions[sid]
    by_id = {q["id"]: q for q in capture["queries"]}
    for query, expected in (("q01_station_revenue", right), ("broken_q01_station_revenue", wrong)):
        q = by_id[query]
        sid, revenue = q["columns"].index("station_id"), q["columns"].index("revenue_eur")
        assert {r[sid]: Decimal(r[revenue]) for r in q["rows"]} == expected
    assert sum(wrong.values()) > sum(right.values())


def test_every_trap_gives_a_different_answer_and_every_question_has_notes(capture: Any) -> None:
    by_id = {q["id"]: q for q in capture["queries"]}
    for qid, q in by_id.items():
        assert q["elapsed_ms"] > 0, qid
        if qid.startswith("broken_"):
            continue
        trap = by_id[f"broken_{qid}"]
        assert (trap["columns"], trap["rows"]) != (q["columns"], q["rows"]), qid
        notes = q["notes"]
        assert notes["approach"] and notes["why"] and notes["trap"], qid
        # the trap's cause is shown beside its SQL; the note adds how to catch it
        assert notes["trap"] != trap["question"]


def test_trap_mistakes_are_the_ones_named(capture: Any, rows: Any) -> None:
    """Expected figures come from the seed rows."""
    by_id = {q["id"]: q for q in capture["queries"]}

    def col(query: str, name: str) -> list[Any]:
        q = by_id[query]
        return [r[q["columns"].index(name)] for r in q["rows"]]

    # null: a charge with no refund drops out of amount - refunded
    charges = rows["fct_charge"]
    assert any(c["refunded_eur"] is None for c in charges)
    assert any(c["refunded_eur"] is not None for c in charges)
    net = sum(c["amount_eur"] - (c["refunded_eur"] or 0) for c in charges)
    kept = sum(
        c["amount_eur"] - c["refunded_eur"] for c in charges if c["refunded_eur"] is not None
    )
    assert sum(map(Decimal, col("q10_fee_revenue", "net_eur"))) == net
    assert sum(Decimal(v or 0) for v in col("broken_q10_fee_revenue", "net_eur")) == kept < net
    # fan-out: one repair counted once per part line
    repairs = len(rows["fct_bike_repair"])
    assert sum(col("q09_parts_per_repair", "repairs")) == repairs
    assert sum(col("broken_q09_parts_per_repair", "repairs")) > repairs
    # snapshot: adding bikes across nights
    nights = len({r["date_key"] for r in rows["fct_station_day"]})
    total = sum(r["bikes_available"] for r in rows["fct_station_day"])
    assert sum(col("broken_q08_bikes_overnight", "bikes")) == total
    assert float(sum(map(Decimal, col("q08_bikes_overnight", "bikes")))) == pytest.approx(
        total / nights,
        abs=0.4,  # eight rounded averages
    )


def test_nightly_snapshot_follows_the_rides_and_repairs(rows: Any) -> None:
    station = {r["station_key"]: r["station_id"] for r in rows["dim_station"]}
    trips = [
        (
            r["bike_key"],
            r["started_at"],
            r["ended_at"],
            station[r["start_station_key"]],
            station[r["end_station_key"]],
        )
        for r in rows["fct_ride"]
    ] + [
        (
            r["bike_key"],
            r["reported_at"],
            r["returned_at"] or datetime.max,
            station[r["station_key"]],
            station[r["station_key"]],
        )
        for r in rows["fct_bike_repair"]
    ]
    for snap in rows["fct_station_day"]:
        midnight = datetime.strptime(str(snap["date_key"]), "%Y%m%d") + timedelta(days=1)
        here = station[snap["station_key"]]
        docked = 0
        for bike in rows["dim_bike"]:
            moves = sorted(t[1:] for t in trips if t[0] == bike["bike_key"])
            if not moves or any(start < midnight < end for start, end, _, _ in moves):
                continue
            done = [m for m in moves if m[1] <= midnight]
            docked += (done[-1][3] if done else moves[0][2]) == here
        # a bike with no ride or repair all month has no known dock, so the count may exceed ours
        idle = len(rows["dim_bike"]) - len({t[0] for t in trips})
        assert docked <= snap["bikes_available"] <= docked + idle, snap


def test_modules_kinds_keys_and_grain(capture: Any) -> None:
    modules = capture["modules"]
    assert 2 <= len(modules) <= 4 and all(m["id"] and m["name"] and m["blurb"] for m in modules)
    tables = capture["tables"]
    assert {t["module"] for t in tables.values() if t["module"]} == {m["id"] for m in modules}
    for name, table in tables.items():
        assert table["label"] and table["grain"] and table["kind"], name
        assert (table["kind"] == "Dimension") == name.startswith("dim_"), name

    def col(table: str, name: str) -> Any:
        return next(c for c in tables[table]["columns"] if c["name"] == name)

    added = col("fct_ride", "payment_method_key")
    assert added["module"] == "billing" and added["references"] == "dim_payment_method"
    assert tables["fct_ride"]["module"] is None
    assert "NK" in col("dim_station", "station_id")["keys"]
    assert col("dim_station", "capacity")["scd"] == "2"
    assert "DD" in col("fct_part_used", "repair_id")["keys"]
    assert tables["fct_station_day"]["kind"] == "Periodic snapshot"


def test_snowflake_moves_attributes_into_outriggers(capture: Any) -> None:
    flat, snow = capture["tables"], capture["snowflake"]["tables"]
    outriggers = {t for t, v in snow.items() if v["kind"] == "Outrigger"}
    assert outriggers == {"dim_zone", "dim_part_category"}
    for dim, outrigger, key in (
        ("dim_station", "dim_zone", "zone_key"),
        ("dim_part", "dim_part_category", "category_key"),
    ):
        link = next(c for c in snow[dim]["columns"] if c["name"] == key)
        assert link["keys"] == ["FK"] and link["references"] == outrigger
        moved = {c["name"] for c in snow[outrigger]["columns"]} - {key}
        assert moved and moved <= {c["name"] for c in flat[dim]["columns"]}
        assert not moved & {c["name"] for c in snow[dim]["columns"]}
        assert snow[dim]["row_count"] == flat[dim]["row_count"]
        assert 0 < snow[outrigger]["row_count"] < flat[dim]["row_count"]
        assert snow[outrigger]["sample_rows"]
    assert snow["dim_part_category"]["module"] == snow["dim_part"]["module"] == "maintenance"


# The captured answers, worked out again from the seed rows in Python.
def places(value: Decimal, n: int) -> str:
    return str(value.quantize(Decimal(1).scaleb(-n), ROUND_HALF_UP))


def mean(values: list[Any], n: int) -> str:
    return places(Decimal(sum(values)) / len(values), n)


def by_plan(rows: Any) -> list[list[Any]]:
    plan = {m["member_key"]: m["plan"] for m in rows["dim_member"]}
    out: list[list[Any]] = []
    for name in sorted(set(plan.values())):
        rides = [r for r in rows["fct_ride"] if plan[r["member_key"]] == name]
        fares = places(sum((r["fare_amount"] for r in rides), Decimal(0)), 2)
        out.append([name, len(rides), fares, mean([r["duration_min"] for r in rides], 1)])
    return out


def per_dock(rows: Any) -> list[list[Any]]:
    """Each station version is divided by its docks times the days it was in force in the window."""
    starts = Counter(r["start_station_key"] for r in rows["fct_ride"])
    first = min(d["full_date"] for d in rows["dim_date"])
    end = max(d["full_date"] for d in rows["dim_date"]) + timedelta(days=1)
    out: list[list[Any]] = []
    for s in sorted(rows["dim_station"], key=lambda s: (s["station_id"], s["valid_from"])):
        days = (min(s["valid_to"].date(), end) - max(s["valid_from"].date(), first)).days
        rides = starts[s["station_key"]]
        rate = places(Decimal(rides) / (s["capacity"] * days), 3)
        out.append(
            [s["station_id"], s["capacity"], f"{s['valid_from']:%Y-%m-%d}", days, rides, rate]
        )
    return out


def daily(rows: Any) -> list[list[Any]]:
    starts = Counter(r["start_date_key"] for r in rows["fct_ride"])
    out: list[list[Any]] = []
    for weekend in (False, True):
        days = [d["date_key"] for d in rows["dim_date"] if d["is_weekend"] is weekend]
        rides = sum(starts[d] for d in days)
        out.append([weekend, len(days), rides, places(Decimal(rides) / len(days), 1)])
    return out


def changers(rows: Any) -> list[list[Any]]:
    """Each plan version is divided by the days of the window it was in force."""
    versions = Counter(m["member_id"] for m in rows["dim_member"])
    starts = Counter(r["member_key"] for r in rows["fct_ride"])
    first = min(d["full_date"] for d in rows["dim_date"])
    end = max(d["full_date"] for d in rows["dim_date"]) + timedelta(days=1)
    out: list[list[Any]] = []
    for m in sorted(rows["dim_member"], key=lambda m: (m["member_id"], m["valid_from"])):
        if versions[m["member_id"]] > 1:
            days = (min(m["valid_to"].date(), end) - max(m["valid_from"].date(), first)).days
            rides = starts[m["member_key"]]
            rate = places(Decimal(rides) / days, 2)
            out.append([m["member_id"], m["plan"], days, rides, rate])
    return out


def repairs(rows: Any) -> list[list[Any]]:
    kind = {b["bike_key"]: b["bike_type"] for b in rows["dim_bike"]}
    out: list[list[Any]] = []
    for name in sorted({kind[r["bike_key"]] for r in rows["fct_bike_repair"]}):
        mine = [r for r in rows["fct_bike_repair"] if kind[r["bike_key"]] == name]
        hours = [
            Decimal(int((r["returned_at"] - r["reported_at"]).total_seconds())) / 3600
            for r in mine
            if r["returned_at"]
        ]
        out.append([name, len(mine), len(mine) - len(hours), mean(hours, 1)])
    return out


def flows(rows: Any) -> list[list[Any]]:
    station = {s["station_key"]: s["station_id"] for s in rows["dim_station"]}
    pairs = Counter(
        (station[r["start_station_key"]], station[r["end_station_key"]]) for r in rows["fct_ride"]
    )
    one_way = [[a, z, n] for (a, z), n in pairs.items() if a != z]
    return sorted(one_way, key=lambda p: (-p[2], p[0], p[1]))[:5]


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("q02_revenue_by_plan", by_plan),
        ("q03_rides_per_dock", per_dock),
        ("q04_daily_rides", daily),
        ("q05_plan_changers", changers),
        ("q06_repair_turnaround", repairs),
        ("q07_top_flows", flows),
    ],
)
def test_captured_answer_matches_the_seed_rows(
    capture: Any, rows: Any, query: str, expected: Any
) -> None:
    got = next(q for q in capture["queries"] if q["id"] == query)["rows"]
    assert got == expected(rows)
