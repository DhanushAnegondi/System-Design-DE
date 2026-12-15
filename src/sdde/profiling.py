"""P29 profiling observers on PostgreSQL 16: the cases of content/claims/p29.md.
The printable SQL is sql/patterns/p29/cards.sql. `drop` removes one guard."""

import json
from collections.abc import Generator
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import contextmanager
from datetime import date
from typing import Any

from sdde import cardrun
from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p29"
PUBLISH, STAGE = "publish_function", "stage_function"

# guard -> [(card, text to replace, replacement)]
MUTATIONS = {
    "no_empty_rule": [(PUBLISH, "CASE WHEN p.row_count = 0 THEN 'no_rows' END,", "")],
    "plain_inequality": [
        (PUBLISH, "ride_day IS DISTINCT FROM b.ride_day", "ride_day <> b.ride_day")
    ],
    "empty_in_baseline": [(PUBLISH, " AND pr.row_count > 0", "")],
    "override_any": [(PUBLISH, "f.rule IN ('ids', 'other_day', 'fare_missing')", "false")],
    "no_status_check": [
        (PUBLISH, "IF b.status IN ('published', 'replaced') THEN", "IF false THEN")
    ],
    "no_stale_check": [(PUBLISH, "AND version > b.version) THEN", "AND false) THEN")],
    "no_publish_lock": [
        (
            PUBLISH,
            "PERFORM pg_advisory_xact_lock(1, b.ride_day - DATE '2000-01-01'); -- publish",
            "-- publish",
        )
    ],
    "unguarded_staging": [
        (STAGE, "PERFORM pg_advisory_xact_lock(1, p_day - DATE '2000-01-01'); -- stage", "-- stage")
    ],
}
GUARDS = tuple(MUTATIONS)

# A test trigger: the session named 'pause' stops at its profile insert until the harness lets go.
PAUSE = """
CREATE FUNCTION pause() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('application_name') = 'pause' THEN
        PERFORM pg_advisory_xact_lock(99, 0);
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER pause BEFORE INSERT ON profiles FOR EACH ROW EXECUTE FUNCTION pause();
"""


def day(n: int) -> date:
    return date(2026, 3, n)


def rides(
    d: date,
    n: int = 40,
    fare: float | None = None,
    no_zone: int = 0,
) -> list[dict[str, Any]]:
    """n rides of day d, fares cycle 8..16 unless one is given; the first `no_zone` have no zone."""
    return [
        {
            "row_num": i,
            "ride_id": f"{d}-{i}",
            "ride_day": str(d),
            "zone": None if i <= no_zone else f"z{i % 4}",
            "fare": (8, 10, 12, 14, 16)[(i - 1) % 5] if fare is None else fare,
        }
        for i in range(1, n + 1)
    ]


class P29(cardrun.Cards):
    def __init__(self, admin: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        super().__init__(admin, SQL, MUTATIONS, drop)

    # --- helpers ---------------------------------------------------------------------------------

    def reset(self, history: int = 7) -> list[str]:
        pg.script(self.admin, SQL / "001_schema.sql")
        for name in ("schema", STAGE, PUBLISH):
            assert "results" in self.card(name), self.ran[name]
        return [self.load(f"d{n}", day(n), 1, rides(day(n))) for n in range(1, history + 1)]

    def stage(
        self, batch: str, d: date, version: int, rows: list[Any], conn: pg.Conn | None = None
    ) -> str:
        text = json.dumps(rows)
        out = self.send(f"SELECT stage_batch('{batch}', '{d}', {version}, '{text}')", conn)
        return out["results"][0][0][0] if "results" in out else out["sqlstate"]

    def publish(self, batch: str, conn: pg.Conn | None = None) -> str:
        if batch == "d8-cents":  # the printed call
            out = self.card("call_publish", conn)
            return out["results"][0][0][0] if "results" in out else out["sqlstate"]
        out = self.send(f"SELECT publish_batch('{batch}')", conn)
        return out["results"][0][0][0] if "results" in out else out["sqlstate"]

    def load(self, batch: str, d: date, version: int, rows: list[Any]) -> str:
        assert self.stage(batch, d, version, rows) == "staged", batch
        return self.publish(batch)

    def override(self, batch: str, rule: str) -> None:
        self.ok(f"INSERT INTO overrides VALUES ('{batch}', '{rule}', 'on-call', 'checked')")

    def profile(self, batch: str) -> list[Any]:
        found = self.rows(
            "SELECT row_count, zone_missing, fare_missing, id_problems, other_day, fare_middle, "
            f"usual_days, usual_rows, usual_fare, failed FROM profiles WHERE batch_id = '{batch}'"
        )
        return found[0] if found else []

    def failed(self, batch: str) -> list[str]:
        found = self.profile(batch)
        return found[-1] if found else []

    def status(self, batch: str) -> str:
        return self.one(f"SELECT status FROM batches WHERE batch_id = '{batch}'")

    def live(self, n: int) -> list[Any]:
        found = self.rows(
            "SELECT ride_day, batch_id, count(*), sum(fare)::text FROM rides "
            f"WHERE ride_day = '{day(n)}' GROUP BY ride_day, batch_id"
        )
        return found[0] if len(found) == 1 else found

    def state(self, n: int = 8) -> dict[str, Any]:
        mine = f"SELECT batch_id FROM batches WHERE ride_day = '{day(n)}'"
        return {
            "statuses": self.rows(
                f"SELECT batch_id, status FROM batches WHERE ride_day = '{day(n)}' ORDER BY version"
            ),
            "live": self.live(n),
            "profiles": [
                r[0]
                for r in self.rows(
                    f"SELECT batch_id FROM profiles WHERE batch_id IN ({mine}) ORDER BY 1"
                )
            ],
        }

    @contextmanager
    def held_back(self) -> Generator[None]:
        self.ok("SELECT pg_advisory_lock(99, 0)")
        try:
            yield
        finally:
            self.ok("SELECT pg_advisory_unlock(99, 0)")

    @contextmanager
    def three(self) -> Generator[tuple[pg.Conn, pg.Conn, ThreadPoolExecutor]]:
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=2) as pool:
            a.execute("SET application_name = 'pause'")
            for conn in (a, b):
                conn.execute("SET statement_timeout = '30s'")
            yield a, b, pool

    def result(self, future: Future[str]) -> str:
        return future.result(timeout=40)

    # --- cases -----------------------------------------------------------------------------------

    def history(self) -> dict[str, Any]:
        results = self.reset()
        return {"results": results, "rides": self.one("SELECT count(*) FROM rides")}

    def day8(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        batches = {
            "d8-cents": [r | {"fare": r["fare"] * 100} for r in rides(d)],
            "d8-zones": rides(d, no_zone=10),
            "d8-short": rides(d, 20),
            "d8-empty": [],
            "d8-good": rides(d),
        }
        out: dict[str, Any] = {}
        for version, (batch, rows) in enumerate(batches.items(), 1):
            out[batch] = {"result": self.load(batch, d, version, rows)}
            out[batch]["profile"] = self.profile(batch)
        self.card("override")
        out["override_cents"] = self.publish("d8-cents")
        out["good_again"] = self.publish("d8-good")
        out["live"] = self.live(8)
        return out

    def first_empty(self) -> dict[str, Any]:
        self.reset(0)
        result = self.load("e1", day(1), 1, [])
        return {"result": result, "failed": self.failed("e1")}

    def empty_baseline(self) -> dict[str, Any]:
        self.reset(0)
        self.stage("e1", day(1), 1, [])
        self.override("e1", "no_rows")
        empty = self.publish("e1")
        for n in (2, 3, 4):
            self.load(f"d{n}", day(n), 1, rides(day(n)))
        later = self.load("d5", day(5), 1, rides(day(5)))
        profile = self.profile("d5")
        return {"empty": empty, "later": later, "usual_days": profile[6], "usual_rows": profile[7]}

    def history_depth(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for n in (2, 3):
            self.reset(n)
            result = self.load("short", day(8), 1, rides(day(8), 20))
            out[str(n)] = [result, self.failed("short")]
        return out

    def limits(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        cases = (
            {f"rows_{n}": rides(d, n) for n in (27, 28, 60, 61)}
            | {f"fare_{f}": rides(d, fare=f) for f in (5.99, 6, 24, 24.01)}
            | {f"zones_{n}": rides(d, no_zone=n) for n in (2, 3)}
        )
        out: dict[str, Any] = {}
        for version, (name, rows) in enumerate(cases.items(), 1):
            result = self.load(name, d, version, rows)
            out[name] = [result, self.failed(name)]
        return out

    def invalid(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        good = rides(d)
        cases = {
            "all_fares_missing": [r | {"fare": None} for r in good],
            "nan_fare": [*good[:-1], good[-1] | {"fare": "NaN"}],
            "negative_fare": [*good[:-1], good[-1] | {"fare": -1}],
            "repeated_id": [*good[:-1], good[-1] | {"ride_id": good[0]["ride_id"]}],
            "missing_id": [*good[:-1], good[-1] | {"ride_id": None}],
            "other_day": [*good[:-1], good[-1] | {"ride_day": str(day(9))}],
            "no_day": [*good[:-1], good[-1] | {"ride_day": None}],
        }
        out: dict[str, Any] = {}
        for version, (name, rows) in enumerate(cases.items(), 1):
            result = self.load(name, d, version, rows)
            failed = self.failed(name)
            for rule in failed or ["ids", "other_day", "fare_missing"]:
                self.override(name, rule)
            out[name] = {"result": result, "failed": failed, "after_override": self.publish(name)}
        return out

    def replay(self) -> dict[str, Any]:
        self.reset()
        self.stage("v1", day(8), 1, rides(day(8), fare=100))
        self.override("v1", "fare")
        assert self.publish("v1") == "published"
        self.ok("DELETE FROM overrides")
        return {
            "result": self.publish("v1"),
            "status": self.status("v1"),
            "rides": self.one("SELECT count(*) FROM rides WHERE batch_id = 'v1'"),
        }

    def stale(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        self.stage("v1", d, 1, rides(d, fare=10))
        self.load("v2", d, 2, rides(d))
        out = {"older": self.publish("v1"), "live_after_older": self.live(8)}
        self.load("v3", d, 3, rides(d, 20))  # held
        self.stage("v4", d, 4, [])  # staged only
        self.override("v3", "rows")
        out["held_after_newer_staged"] = self.publish("v3")
        out["live_after_held"] = self.live(8)
        self.stage("w1", day(9), 1, rides(day(9)))
        assert self.load("w2", day(9), 2, rides(day(9), 20)) == "held"
        out["older_than_a_held"] = self.publish("w1")
        return out | {"live_day9": self.live(9)}

    def two_publishers(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        self.load("v1", d, 1, rides(d))
        self.stage("v2", d, 2, rides(d, fare=13))
        self.ok(PAUSE)
        with self.three() as (a, b, pool):
            with self.held_back():
                first = pool.submit(self.publish, "v2", a)
                assert self.waits_on(a, first) == "advisory:99"
                second = pool.submit(self.publish, "v2", b)
                waiting = self.waits_on(b, second)
            out = {
                "waiting": waiting,
                "first": self.result(first),
                "second": self.result(second),
            }
        return out | self.state()

    def stage_during_publish(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        self.load("v1", d, 1, rides(d))
        self.stage("v2", d, 2, rides(d, fare=13))
        self.ok(PAUSE)
        with self.three() as (a, b, pool):
            with self.held_back():
                first = pool.submit(self.publish, "v2", a)
                assert self.waits_on(a, first) == "advisory:99"
                staging = pool.submit(self.stage, "v3", d, 3, rides(d, fare=14), b)
                waiting = self.waits_on(b, staging)
            out = {"waiting": waiting, "first": self.result(first), "stage": self.result(staging)}
        out["next"] = self.publish("v3")
        return out | self.state()

    def crash(self) -> dict[str, Any]:
        self.reset()
        d = day(8)
        self.load("v1", d, 1, rides(d))
        self.stage("v2", d, 2, rides(d, fare=13))
        out: dict[str, Any] = {"before": self.state()}
        with pg.session() as publisher:
            publisher.execute("BEGIN")
            assert self.publish("v2", publisher) == "published"  # writes done, not committed
            self.kill(publisher)
        out["after_crash"] = self.state()
        out["retry"] = self.publish("v2")
        out["lost_response"] = self.publish("v2")  # the reply was lost, so the caller asks again
        return out | {"end": self.state()}

    def staged_twice(self) -> dict[str, Any]:
        self.reset()
        self.stage("v1", day(8), 1, rides(day(8)))
        code = self.stage("v1", day(8), 1, rides(day(8), 3))
        n = self.one("SELECT count(*) FROM rides_stage WHERE batch_id = 'v1'")
        return {"sqlstate": code, "stage_rows": n}

    def cross_day(self) -> dict[str, Any]:
        self.reset()
        self.load("d9", day(9), 1, rides(day(9)))
        d = day(9)
        rows = rides(d, fare=13)
        rows[0]["ride_id"] = f"{day(1)}-1"  # already published for 03-01
        self.stage("bad", d, 2, rows)
        both = (
            f"SELECT ride_day, batch_id, count(*), sum(fare)::text FROM rides "
            f"WHERE ride_day IN ('{day(1)}', '{d}') GROUP BY ride_day, batch_id ORDER BY ride_day"
        )
        out: dict[str, Any] = {"rides_before": self.rows(both), "sqlstate": self.publish("bad")}
        out["status"] = self.status("bad")
        out["profile_rows"] = self.one("SELECT count(*) FROM profiles WHERE batch_id = 'bad'")
        return out | {"rides_after": self.rows(both)}

    def step_change(self) -> list[list[Any]]:
        self.reset()
        out: list[list[Any]] = []
        for n in range(8, 13):
            batch = f"d{n}"
            result = self.load(batch, day(n), 1, rides(day(n), fare=25))
            failed = self.failed(batch)
            after = None
            if result == "held":
                self.override(batch, "fare")
                after = self.publish(batch)
            out.append([result, failed, after])
        return out

    def offline(self) -> dict[str, Any]:
        self.reset(2)
        self.stage("empty", day(3), 1, [])
        self.override("empty", "no_rows")
        self.publish("empty")

        def read(conn: pg.Conn | None = None, sql: str | None = None) -> list[Any]:
            out = self.send(sql, conn) if sql else self.card("offline_profiles", conn)
            return out["results"][0]

        out: dict[str, Any] = {"before": read()}
        self.stage("d2b", day(2), 2, rides(day(2), fare=13))
        # the same read, held after its snapshot was taken while the day is replaced
        card = self.cards["offline_profiles"]
        gated = card.replace(
            "FROM batches b ", "FROM (SELECT pg_advisory_xact_lock(99, 0)) AS gate, batches b "
        )
        assert gated != card
        with self.three() as (a, _, pool):
            with self.held_back():
                reading = pool.submit(read, a, gated)
                assert self.waits_on(a, reading) == "advisory:99"
                assert self.publish("d2b") == "published"
            out["during_replacement"] = reading.result(timeout=40)
        return out | {"after": read()}

    def repair(self) -> dict[str, Any]:
        """Day 2 was replaced by wrong content; the source sends the earlier content again."""
        self.reset(2)
        d = day(2)
        self.load("d2b", d, 2, rides(d, fare=13))
        out: dict[str, Any] = {"old_id": self.publish("d2")}
        # one earlier day only, so no relative rule: this replacement fails the zone rule
        out["held_replacement"] = self.load("d2c", d, 3, rides(d, no_zone=10))
        out["visible_while_held"] = self.live(2)
        out["restored"] = self.load("d2d", d, 4, rides(d))
        return out | {"visible_after": self.live(2)}

    def alerts(self) -> dict[str, Any]:
        self.reset(1)
        self.ok(
            "INSERT INTO ride_calendar SELECT d::date, d + INTERVAL '1 day 7 hours' FROM "
            "generate_series(TIMESTAMPTZ '2026-03-01 00:00+00', '2026-03-04 00:00+00', "
            "INTERVAL '1 day') AS d"
        )
        self.load("held-day", day(2), 1, rides(day(2), no_zone=10))
        self.stage("empty", day(4), 1, [])
        self.override("empty", "no_rows")
        assert self.publish("empty") == "published"
        self.ok("UPDATE batches SET staged_at = TIMESTAMPTZ '2026-03-09 06:00+00'")

        def first(name: str) -> list[Any]:
            return self.card(name)["results"][0]

        waiting = self.cards["alert_waiting"].replace("09:00+00", "07:00+00")
        out: dict[str, Any] = {"waiting_early": self.ok(waiting)[0]}
        out["waiting"] = first("alert_waiting")
        out["not_published"] = first("alert_not_published")
        out["row_count_clean"] = first("alert_row_count")
        self.ok("UPDATE rides SET fare = 99 WHERE ride_id = '2026-03-01-2'")
        out["row_count_changed_value"] = self.ok(self.cards["alert_row_count"])[0]
        self.ok("DELETE FROM rides WHERE ride_id = '2026-03-01-1'")
        out["row_count_one_deleted"] = self.ok(self.cards["alert_row_count"])[0]
        self.ok("DELETE FROM rides WHERE batch_id = 'd1'")
        out["row_count_all_deleted"] = self.ok(self.cards["alert_row_count"])[0]
        self.load("d1b", day(1), 2, rides(day(1)))
        out["row_count_after_republish"] = self.ok(self.cards["alert_row_count"])[0]
        return out

    def null_frac(self) -> dict[str, Any]:
        self.reset()
        self.stage("v1", day(8), 1, rides(day(8), no_zone=10))
        self.override("v1", "zones")
        self.publish("v1")
        out = self.card("engine_statistics")
        return {
            "rides": self.one("SELECT count(*) FROM rides"),
            "zone_null_frac": out["results"][0][0][0],
        }


CASES = (
    "history",
    "day8",
    "first_empty",
    "empty_baseline",
    "history_depth",
    "limits",
    "invalid",
    "replay",
    "stale",
    "two_publishers",
    "stage_during_publish",
    "crash",
    "staged_twice",
    "cross_day",
    "step_change",
    "offline",
    "repair",
    "alerts",
    "null_frac",
)


def capture(conn: pg.Conn, drop: str = "") -> dict[str, Any]:
    p = P29(conn, drop)
    out: dict[str, Any] = {}
    for name in CASES:
        try:
            out[name] = getattr(p, name)()
        except Exception as exc:
            if not drop:
                raise
            out[name] = {"mutant_broke_the_case": type(exc).__name__}
            conn.rollback()
            conn.execute("SELECT pg_advisory_unlock_all()")
    return out | {"ran": p.ran}
