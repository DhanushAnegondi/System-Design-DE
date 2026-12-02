"""M2: grain and fact types on the unchanged bike-share model, plus turn-aways and the loads.

`uv run python scripts/capture_grain.py` writes sql/modeling/grain/002_seed_factless.sql and
data/modeling/grain/captured/capture.json. `--mutate` drops the revision condition from the
snapshot upsert and writes to results/m1-m3/mutant-grain.json instead. Needs Docker.
"""

import importlib.util
import random
import sys
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any, LiteralString, cast

from sdde import pgcapture as pg

ROOT = pg.ROOT
BASE = ROOT / "sql" / "modeling" / "bike-share"
SQL = ROOT / "sql" / "modeling" / "grain"
OUT = ROOT / "data" / "modeling" / "grain" / "captured" / "capture.json"
REVISION_GUARD = "WHERE excluded.source_revision > t.source_revision"


def _bikeshare() -> Any:
    spec = importlib.util.spec_from_file_location("cm", ROOT / "scripts" / "capture_modeling.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.build_rows()


def build_rows() -> dict[str, list[dict[str, Any]]]:
    """30 turned-away attempts; TA-001 and TA-002 are one member twice within a minute."""
    base, rng = _bikeshare(), random.Random(20261127)

    def version(table: str, natural: str, value: str, when: datetime) -> dict[str, Any] | None:
        return next(
            (
                v
                for v in base[table]
                if v[natural] == value and v["valid_from"] <= when < v["valid_to"]
            ),
            None,
        )

    members = sorted({m["member_id"] for m in base["dim_member"]})
    # TA-001 and TA-002: one member, 40 seconds apart, either side of a plan change.
    change = next(
        v
        for v in base["dim_member"]
        if v["is_current"]
        and datetime(2026, 9, 2) < v["valid_from"] < datetime(2026, 9, 30)
        and sum(m["member_id"] == v["member_id"] for m in base["dim_member"]) == 2
    )
    rows: list[dict[str, Any]] = []
    while len(rows) < 30:
        i = len(rows)
        station = f"ST-{1 if i < 2 else (i - 2) % 8 + 1:02d}"
        when = datetime(2026, 9, 17, 8) + timedelta(minutes=rng.randrange(14 * 24 * 60))
        member = rng.choice(members)
        if i < 2:
            member = change["member_id"]
            when = change["valid_from"] + timedelta(seconds=40 * i - 20)
        joined = version("dim_member", "member_id", member, when)
        at = version("dim_station", "station_id", station, when)
        if joined is None or at is None:
            continue
        rows.append(
            {
                "turnaway_id": f"TA-{i + 1:03d}",
                "date_key": int(when.strftime("%Y%m%d")),
                "station_key": at["station_key"],
                "member_key": joined["member_key"],
                "tried_at": when,
            }
        )
    return {"fct_dock_turnaway": rows}


Batch = list[tuple[int, str, int, int]]


def snapshot_load(
    conn: pg.Conn, load: dict[str, str], batch: Batch, disconnect: bool = False
) -> list[list[Any]]:
    """One batch, one transaction; returns [revision, count, result] per distinct input.

    `disconnect` closes the session after the load-table write and before the fact write.
    """
    with conn.transaction():
        conn.execute("TRUNCATE snapshot_input")
        for row in batch:
            conn.execute("INSERT INTO snapshot_input VALUES (%s, %s, %s, %s)", row)
        for name, statement in load.items():
            if name == "upsert_fact" and disconnect:
                conn.close()
                raise pg.Crash
            conn.execute(cast("LiteralString", statement))
        return pg.query(
            conn,
            "SELECT source_revision, bikes_available, result FROM snapshot_result ORDER BY 1, 2, 3",
        )


Turnaway = list[Any]


def turnaway_load(conn: pg.Conn, batch: list[Turnaway], disconnect: bool = False) -> list[str]:
    """One batch, one transaction. A new ID with two different rows in the batch is held whole."""
    variants: dict[str, list[Turnaway]] = {}
    for row in batch:
        if row not in variants.setdefault(row[0], []):
            variants[row[0]].append(row)
    stored = "SELECT * FROM grain.fct_dock_turnaway WHERE turnaway_id = %s"
    hold = "INSERT INTO grain.dock_turnaway_conflict VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING"
    out: list[str] = []
    with conn.transaction():
        for turnaway_id, rows in variants.items():
            old = conn.execute(stored, [turnaway_id]).fetchone()
            if old is None and len(rows) == 1:
                conn.execute("INSERT INTO grain.fct_dock_turnaway VALUES (%s,%s,%s,%s,%s)", rows[0])
                if disconnect:
                    conn.close()
                    raise pg.Crash
                out.append("accepted")
                continue
            for row in rows:
                if old is not None and list(old) == row:
                    out.append("duplicate")
                    continue
                conn.execute(hold, row)
                out.append("conflict")
    return out


def _turnaways(conn: pg.Conn) -> dict[str, Any]:
    counts = (
        "SELECT (SELECT count(*) FROM grain.fct_dock_turnaway), "
        "(SELECT count(*) FROM grain.dock_turnaway_conflict)"
    )
    stored = "SELECT * FROM grain.fct_dock_turnaway WHERE turnaway_id = %s"

    def send(batch: list[Turnaway]) -> dict[str, Any]:
        outcomes = turnaway_load(conn, batch)
        rows, conflicts = pg.query(conn, counts)[0]
        return {"outcomes": outcomes, "rows": rows, "conflicts": conflicts}

    first = list(conn.execute(stored, ["TA-001"]).fetchone() or [])
    other = [*first[:4], first[4] - timedelta(hours=1)]
    new, rival = ["TA-901", *first[1:]], ["TA-901", *other[1:]]
    out: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        out["rerun"] = send([first])
        out["other_content"] = send([other])
        out["conflict_again"] = send([other])
        out["first_row_kept"] = list(conn.execute(stored, ["TA-001"]).fetchone() or []) == first
    with conn.transaction(force_rollback=True):
        out["same_batch_rivals"] = send([new, new, rival])
    return out


def _reload(conn: pg.Conn, load: dict[str, str], q: dict[str, str]) -> dict[str, Any]:
    whole = "SELECT * FROM bikeshare.fct_station_day ORDER BY 1, 2"
    tables = (whole, "SELECT * FROM grain.station_night_load ORDER BY 1, 2")
    baseline = [pg.query(conn, t) for t in tables]
    base = pg.query(
        conn,
        "SELECT bikes_available FROM bikeshare.fct_station_day "
        "WHERE date_key = 20260930 AND station_key = 3",
    )[0][0]
    a, b = base, base + 2

    def state() -> dict[str, Any]:
        stored = pg.query(conn, q["stored"])
        return {
            "stored": stored,
            "rows": len(stored),
            "fact": pg.query(conn, q["fact"]),
            "rejected": pg.query(conn, q["rejected"]),
        }

    def send(revision: int, bikes: int) -> dict[str, Any]:
        results = snapshot_load(conn, load, [(20260930, "ST-02", revision, bikes)])
        return {"results": results} | state()

    walk: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        conn.execute(cast("LiteralString", q["remove_load"]))
        conn.execute(cast("LiteralString", q["remove_fact"]))
        walk["rev1"] = send(1, a)
        walk["rev1_again"] = send(1, a)
        walk["rev2"] = send(2, b)
        walk["rev1_late"] = send(1, a)
        walk["rev2_other"] = send(2, b + 1)
        walk["rev3"] = send(3, b + 3)
        walk["rev2_other_after_rev3"] = send(2, b + 1)
        walk["rev2_other_repeated"] = send(2, b + 1)
        with conn.transaction(force_rollback=True):
            before = pg.query(conn, q["fact"])
            conn.execute(cast("LiteralString", q["unconditional"]), {"bikes": a})
            unguarded = {"before": before, "after": pg.query(conn, q["fact"])}
    return {
        "reload": walk,
        "unconditional_upsert": unguarded,
        "reload_baseline_restored": [pg.query(conn, t) for t in tables] == baseline,
    }


def _batches(conn: pg.Conn, load: dict[str, str], one: str, q: dict[str, str]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        before = pg.query(conn, q["fact"])
        out["one_statement"] = pg.run(conn, one)
        out["count_unchanged"] = pg.query(conn, q["fact"]) == before
        for case, counts in (("exact_pair", (6, 6)), ("contradictory_pair", (6, 9))):
            with conn.transaction(force_rollback=True):
                conn.execute(cast("LiteralString", q["remove_load"]))
                conn.execute(cast("LiteralString", q["remove_fact"]))
                results = snapshot_load(conn, load, [(20260930, "ST-02", 1, n) for n in counts])
                out[case] = {
                    "results": results,
                    "rows": len(pg.query(conn, q["stored"])),
                    "rejected": pg.query(conn, q["rejected"]),
                }
    return out


def pickup(
    conn: pg.Conn, q: dict[str, str], at: str | None, repair: str, disconnect: bool = False
) -> dict[str, Any]:
    """Accept, or classify and (for a conflict) record, in one transaction."""
    params = {"id": repair, "at": at}
    result = "set"
    with conn.transaction():
        returned = pg.query(conn, q["pickup"], params)
        if not returned:
            result = pg.query(conn, q["classify"], params)[0][0]
            if result == "conflict":
                conn.execute(cast("LiteralString", q["record_conflict"]), params)
        if disconnect:
            conn.close()
            raise pg.Crash
    rows = pg.query(conn, q["stored"], params)
    return {"returned": returned, "result": result, "stored": rows[0][0] if rows else None}


def _milestones(conn: pg.Conn, q: dict[str, str]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        conn.execute(cast("LiteralString", q["seed_repair"]))
        for case, at, repair in (
            ("before_report", "2026-09-20 08:00:00", "RP-900"),
            ("first", "2026-09-20 11:00:00", "RP-900"),
            ("rerun", "2026-09-20 11:00:00", "RP-900"),
            ("older", "2026-09-20 10:00:00", "RP-900"),
            ("later", "2026-09-20 12:00:00", "RP-900"),
            ("null_time", None, "RP-900"),
            ("unknown_repair", "2026-09-20 11:00:00", "RP-999"),
            ("after_repair", "2026-09-20 11:00:00", "RP-901"),
        ):
            out[case] = pickup(conn, q, at, repair)
        out["conflicts"] = pg.query(conn, q["conflicts"])
    return out


def _disconnects(
    conn: pg.Conn, load: dict[str, str], setup: str, files: dict[str, dict[str, str]]
) -> dict[str, Any]:
    """Real loaders on their own session, cut off before commit. Runs last: it commits."""
    reload_q, q = files["snapshot_reload"], files["milestone_replay"]
    out: dict[str, Any] = {}

    def cut(action: Callable[[pg.Conn], Any]) -> None:
        loader = pg.session()
        loader.execute(cast("LiteralString", setup))
        pg.crashes(lambda: action(loader))

    def seen(statement: str, params: Any = None) -> list[list[Any]]:
        with pg.session() as other:
            return pg.query(other, statement, params)

    conn.execute(cast("LiteralString", reload_q["remove_load"]))
    conn.execute(cast("LiteralString", reload_q["remove_fact"]))
    batch: Batch = [(20260930, "ST-02", 1, 6)]
    cut(lambda c: snapshot_load(c, load, batch, disconnect=True))
    out["snapshot"] = {
        "after_cut": [seen(reload_q["stored"]), seen(reload_q["fact"])],
        "retry": snapshot_load(conn, load, batch),
        "replay": snapshot_load(conn, load, batch),
        "stored": seen(reload_q["stored"]),
    }

    count = "SELECT count(*) FROM grain.fct_dock_turnaway"
    row = list(conn.execute("SELECT * FROM grain.fct_dock_turnaway LIMIT 1").fetchone() or [])
    row[0] = "TA-902"
    cut(lambda c: turnaway_load(c, [row], disconnect=True))
    out["turnaway"] = {
        "after_cut": seen(count)[0][0],
        "retry": turnaway_load(conn, [row]),
        "replay": turnaway_load(conn, [row]),
        "rows": seen(count)[0][0],
    }

    conn.execute(cast("LiteralString", q["seed_repair"]))
    one = {"id": "RP-900"}
    for case, at in (
        ("pickup_accept", "2026-09-20 11:00:00"),
        ("pickup_conflict", "2026-09-20 12:00:00"),
    ):
        cut(lambda c, at=at: pickup(c, q, at, "RP-900", disconnect=True))
        after = {"stored": seen(q["stored"], one)[0][0], "conflicts": len(seen(q["conflicts"]))}
        retry = pickup(conn, q, at, "RP-900")["result"]
        replay = pickup(conn, q, at, "RP-900")["result"]
        out[case] = {
            "after_cut": after,
            "retry": retry,
            "replay": replay,
            "stored": seen(q["stored"], one)[0][0],
            "conflicts": len(seen(q["conflicts"])),
        }
    return out


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    for path in (BASE / "001_schema.sql", BASE / "002_seed.sql"):
        pg.script(conn, path)
    pg.script(conn, SQL / "001_factless.sql")
    pg.script(conn, SQL / "002_seed_factless.sql")
    load = pg.steps(SQL / "003_snapshot_load.sql")
    if mutate:
        assert REVISION_GUARD in load["upsert_load"]
        load["upsert_load"] = load["upsert_load"].replace(REVISION_GUARD, "")
    setup = load.pop("setup")
    conn.execute(cast("LiteralString", setup))
    files = {
        p.stem.removeprefix("q_"): pg.steps(p) for p in sorted((SQL / "queries").glob("*.sql"))
    }

    tables = ("fct_ride", "fct_station_day", "fct_bike_repair")
    row_counts = {
        t: pg.query(conn, f"SELECT count(*) FROM bikeshare.{t}")[0][0] for t in tables
    } | {
        t: pg.query(conn, f"SELECT count(*) FROM grain.{t}")[0][0]
        for t in ("fct_dock_turnaway", "station_night_load")
    }

    queries: dict[str, Any] = {}
    for name in ("grain_check", "transaction_sample", "turnaway_count", "snapshot_avg",
                 "snapshot_sum_wrong", "mixed_grain_fanout"):  # fmt: skip
        queries[name] = pg.run(conn, files[name][name])
    queries["same_member_two_versions"] = pg.run(
        conn, files["turnaway_count"]["same_member_two_versions"]
    )

    gaps = files["snapshot_gaps"]
    avg = files["snapshot_avg"]["snapshot_avg"]
    gap_out: dict[str, Any] = {
        "expected_pairs": pg.query(conn, gaps["expected_pairs"])[0][0],
        "baseline": pg.query(conn, gaps["problems"]),
    }
    st05 = "(SELECT station_key FROM bikeshare.dim_station WHERE station_id = 'ST-05')"
    st02 = st05.replace("ST-05", "ST-02")
    for case, where in (
        ("st02_last_night_removed", f"station_key IN {st02} AND date_key = 20260930"),
        ("one_night_removed", f"station_key IN {st05} AND date_key = 20260923"),
        ("station_removed", f"station_key IN {st05}"),
    ):
        with conn.transaction(force_rollback=True):
            delete = f"DELETE FROM bikeshare.fct_station_day WHERE {where}"
            conn.execute(cast("LiteralString", delete))
            gap_out[case] = {
                "problems": pg.query(conn, gaps["problems"]),
                "average": pg.query(conn, avg),
            }
    queries["snapshot_gaps"] = gap_out

    with conn.transaction(force_rollback=True):
        dup = {k: pg.run(conn, v) for k, v in files["snapshot_duplicate"].items()}
        dup["grain_check"] = pg.run(conn, files["grain_check"]["grain_check"])
    queries["snapshot_duplicate"] = dup

    reload_q = files["snapshot_reload"]
    reload = _reload(conn, load, reload_q)
    queries["batch_duplicates"] = _batches(
        conn, load, files["batch_duplicates"]["one_statement"], reload_q
    )
    with conn.transaction(force_rollback=True):
        check = files["check_null_gap"]
        with conn.transaction(force_rollback=True):
            gap = {"original_accepts": pg.run(conn, check["no_pickup"])}
        conn.execute(cast("LiteralString", check["guard"]))
        for case in ("no_pickup", "before_pickup", "valid"):
            with conn.transaction(force_rollback=True):
                gap[case] = pg.run(conn, check[case])
    queries["check_null_gap"] = gap

    out = {
        "row_counts": row_counts,
        "queries": queries,
        "turnaway_load": _turnaways(conn),
        "milestones": _milestones(conn, files["milestone_replay"]),
    } | reload
    return out | {"disconnects": _disconnects(conn, load, setup, files)}


def main() -> int:
    (SQL / "002_seed_factless.sql").write_text(
        pg.inserts("grain", build_rows(), "scripts/capture_grain.py"),
        encoding="utf-8",
        newline="\n",
    )
    if "--mutate" in sys.argv:
        return pg.server(
            lambda c: capture(c, True), ROOT / "results" / "m1-m3" / "mutant-grain.json"
        )
    return pg.server(capture, OUT)


if __name__ == "__main__":
    sys.exit(main())
