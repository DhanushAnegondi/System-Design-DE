"""G14 observability at 500 pipelines: a real run of DuckDB in process on our seed.

`uv run python scripts/capture_pipeline_observability_at_500.py`. No Docker, no randomness, no
wall clock. Writes data/pipeline-observability-at-500/{night,edge-cases}.json.
"""

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb

from sdde import observability_500 as o

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "pipeline-observability-at-500"
PRINTED = (
    "schema", "partial_index_pg", "deliver", "generate", "page_tier",
    "roots", "slo", "unwatched", "cycles", "deadlines",
)  # fmt: skip
ROOT_COLUMNS = ("pipeline_id", "team", "page_tier", "since", "late_periods")
H, D = o.HOUR, o.DAY
M20, H6 = timedelta(minutes=20), timedelta(hours=6)
Row = dict[str, Any]


def dump(value: Any) -> str:
    return json.dumps(value, indent=1, default=str) + "\n"  # str: times


def at(day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 11, day, hour, minute)


def roots(con: duckdb.DuckDBPyConnection, as_of: datetime) -> list[Row]:
    return [dict(zip(ROOT_COLUMNS, r, strict=True)) for r in o.run(con, "roots", as_of=as_of)]


def root_ids(con: duckdb.DuckDBPyConnection, as_of: datetime) -> list[str]:
    return [r["pipeline_id"] for r in roots(con, as_of)]


def step(con: duckdb.DuckDBPyConnection, as_of: datetime) -> Row:
    """One evaluator pass at `as_of`, with the naive late count beside it."""
    late = o.run(con, "late", as_of=as_of)
    result = o.evaluate(con, as_of)
    return {
        "as_of": as_of,
        "late_periods": len(late),
        "late_pipelines": len({r[0] for r in late}),
        "roots": root_ids(con, as_of),
        "alerts_opened": result["opened"],
        "alerts_closed": result["closed"],
        "notify": result["notify"],
    }


def night() -> Row:
    con = o.connect()
    o.seed_night(con)
    version = con.execute("SELECT version()").fetchone()
    assert version is not None
    state = {
        t: con.execute(f"SELECT count(*) FROM {t}").fetchall()[0][0]
        for t in ("pipelines", "dependencies", "expectations")
    }
    tiers = con.execute(
        "SELECT pipeline_id, tier, page_tier FROM pipelines ORDER BY ALL"
    ).fetchall()
    timeline = [step(con, at(29, hour, 30)) for hour in range(6)]  # 00:30 to 05:30
    at_0530 = timeline[-1]
    out: Row = {
        "kind": "duckdb run",
        "engine": f"DuckDB {version[0]}",
        "sql": {name: o.read(name) for name in PRINTED},
        "pipelines": [
            {"pipeline_id": p[0], "team": p[1], "tier": p[2], "period": p[3], "due_after": p[4]}
            for p in o.NIGHT_PIPELINES
        ],
        "edges": [list(e) for e in o.NIGHT_EDGES],
        "rows": state,
        "page_tiers": {pid: page for pid, _, page in tiers},
        "timeline": timeline,
        "at_0530": {
            "late_periods": at_0530["late_periods"],
            "late_pipelines": at_0530["late_pipelines"],
            "roots": roots(con, at(29, 5, 30)),
            "alerts_open": con.execute(
                "SELECT count(*) FROM alerts WHERE closed_at IS NULL"
            ).fetchone()[0],  # type: ignore[index]
            "first_notification": timeline[0][
                "notify"
            ],  # opened once, at 00:30; later passes add none
        },
    }
    # the root delivers its six late hours at 05:40 (T); the pass at T+1, T+29 and T+31 minutes
    delivered = at(29, 5, 40)
    for start in [at(28, 23)] + [at(29, h) for h in range(5)]:
        o.deliver(con, "rides_raw", start, delivered)
    plain = o.without_hold(o.read("roots"))
    out["recovery"] = {
        "delivered_at": delivered,
        "passes": [step(con, at(29, *t)) for t in ((5, 41), (6, 9), (6, 11))],
        "without_hold_roots": len(con.execute(plain, {"as_of": at(29, 5, 41)}).fetchall()),
    }
    fresh = o.connect()
    o.seed_night(fresh)
    out["finance_0630"] = {
        "late_periods": len(o.run(fresh, "late", as_of=at(29, 6, 30))),
        "roots": root_ids(fresh, at(29, 6, 30)),
    }
    return out


def chain(delivered: dict[str, datetime | None]) -> list[str]:
    con = o.connect()
    pipes: list[o.Pipeline] = [
        (n, "t" + n.lower(), t, H, M20, True) for n, t in (("A", 3), ("B", 2), ("C", 1))
    ]
    o.add_registry(con, pipes, [("A", "B"), ("B", "C")])
    for pid, when in delivered.items():
        o.expect(con, pid, at(29, 14), when)
    o.set_page_tiers(con)
    return root_ids(con, at(29, 15, 30))


def daily(late_hour: datetime) -> list[str]:
    con = o.connect()
    o.add_registry(con, [("H", "th", 2, H, M20, True), ("D", "td", 1, D, H6, True)], [("H", "D")])
    o.expect(con, "H", late_hour, None)
    o.expect(con, "D", at(28, 0), None)
    o.set_page_tiers(con)
    return root_ids(con, at(29, 7))


def objective_and_marks() -> Row:
    con = o.connect()
    o.add_registry(con, [("Q", "tq", 1, D, H6, True)], [])
    o.expect(con, "Q", at(28, 0), None)
    first = o.deliver(con, "Q", at(28, 0), at(29, 5, 50))
    second = o.deliver(con, "Q", at(28, 0), at(29, 6, 10))
    before = o.run(con, "slo", as_of=at(29, 6, 15))
    con.execute("UPDATE expectations SET delivered_at = NULL")  # the withdrawal, by hand
    late_after_withdrawal = [r[0] for r in o.run(con, "late", as_of=at(29, 6, 15))]
    corrected = o.deliver(con, "Q", at(28, 0), at(29, 9))
    return {
        "double_success": {"first_mark_rows": first, "second_mark_rows": second},
        "withdrawn": {
            "slo_before": [list(r) for r in before],
            "late_after_withdrawal": late_after_withdrawal,
            "corrected_mark_rows": corrected,
            "slo_after": [list(r) for r in o.run(con, "slo", as_of=at(29, 9, 30))],
        },
    }


def unwatched() -> Row:
    con = o.connect()
    pipes: list[o.Pipeline] = [
        (f"U{n}", "t", 2, H if n < 3 else D, M20 if n < 3 else H6, True) for n in (1, 2, 3)
    ]
    o.add_registry(con, pipes, [])
    stop = at(27, 12)
    for pid, *_ in pipes:  # hand-set: the last row is due 48 hours after the stop
        con.execute(
            "INSERT INTO expectations (pipeline_id, period_start, period_end, due_at) "
            "VALUES (?, ?, ?, ?)",
            [pid, at(29, 10), at(29, 11), at(29, 12)],
        )
    return {
        f"{hours}h_after_stop": [
            r[0] for r in o.run(con, "unwatched", as_of=stop + timedelta(hours=hours))
        ]
        for hours in (30, 35, 36, 40)
    }


def cycle() -> Row:
    con = o.connect()
    pipes: list[o.Pipeline] = [
        (n, "t", t, H, M20, True) for n, t in (("A", 3), ("B", 2), ("C", 1), ("D", 3))
    ]
    o.add_registry(con, pipes, [("A", "B"), ("B", "C"), ("C", "A"), ("D", "A")])
    members = [r[0] for r in o.run(con, "cycles")]
    o.set_page_tiers(con)
    for pid in "ABC":
        o.expect(con, pid, at(29, 14), None)
    return {
        "members": members,
        "page_tiers": dict(con.execute("SELECT pipeline_id, page_tier FROM pipelines").fetchall()),
        "roots_of_all_late_cycle": root_ids(con, at(29, 15, 30)),
    }


def generator() -> Row:
    con = o.connect()
    pipes: list[o.Pipeline] = [
        ("X", "tx", 2, H, M20, True), ("Y", "ty", 1, D, H6, True), ("Z", "tz", 3, H, M20, False),
    ]  # fmt: skip
    o.add_registry(con, pipes, [])
    now = at(29, 5, 30)
    added = o.generate(con, now, now)
    o.deliver(con, "X", at(29, 0), at(29, 0, 10))
    snapshot = con.execute("SELECT * FROM expectations ORDER BY ALL").fetchall()
    rerun = o.generate(con, now, now)
    unchanged = con.execute("SELECT * FROM expectations ORDER BY ALL").fetchall() == snapshot
    later = o.generate(con, at(29, 6, 30), at(29, 6, 30))
    return {
        "first_run_rows": added,
        "rerun_rows": rerun,
        "rerun_unchanged": unchanged,
        "an_hour_later_rows": later,
    }


def deadlines() -> Row:
    out: Row = {}
    for label, due_after in (
        ("daily_due_6h", H6),
        ("daily_due_equal_20m", M20),
        ("daily_due_10m", timedelta(minutes=10)),
    ):
        con = o.connect()
        o.add_registry(
            con, [("H", "t", 2, H, M20, True), ("D", "t", 1, D, due_after, True)], [("H", "D")]
        )
        o.generate(con, at(28, 0), at(28, 0))
        out[label] = [list(r) for r in o.run(con, "deadlines")]
    return out


def partial_index() -> Row:
    con = o.connect()
    error = None
    try:
        con.execute(o.read("partial_index_pg"))
    except duckdb.Error as exc:
        error = str(exc)
    con.execute("CREATE INDEX expectations_due ON expectations (due_at)")  # no WHERE: builds
    return {"printed_index_error": error, "index_without_where_builds": True}


def edge_cases() -> Row:
    return {
        "partial_index": partial_index(),
        "chain_all_late": {"roots": chain({"A": None, "B": None, "C": None})},
        "chain_gap": {"roots": chain({"A": None, "B": at(29, 15, 10), "C": None})},
        "daily_on_hourly": {
            "hour_inside_day": daily(at(28, 10)),
            "hour_outside_day": daily(at(29, 0)),
        },
        **objective_and_marks(),
        "unwatched": unwatched(),
        "cycle": cycle(),
        "generator_rerun": generator(),
        "deadline_rule": deadlines(),
    }


def capture() -> Row:
    return json.loads(
        dump({"night": night(), "edge-cases": edge_cases()})
    )  # plain values, as read back


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, value in capture().items():
        (OUT / f"{name}.json").write_text(dump(value), encoding="utf-8", newline="\n")
        print(f"wrote data/pipeline-observability-at-500/{name}.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
