"""P25 partitioning and bucketing: the cases of content/claims/p25.md on PostgreSQL 16, and the same
300 rides in PyIceberg. The printable SQL is sql/patterns/p25/cards.sql and is sent as the file
holds it. `drop` removes one guard (a mutation run)."""

# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false
# pyright: reportUnknownParameterType=false

import hashlib
import tempfile
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import suppress
from datetime import date, timedelta
from importlib.metadata import version
from pathlib import Path
from typing import Any, LiteralString, cast

import psycopg
import pyarrow as pa
from pyiceberg.expressions import AlwaysTrue, And, EqualTo
from pyiceberg.partitioning import PartitionField, PartitionSpec
from pyiceberg.schema import Schema
from pyiceberg.transforms import BucketTransform, DayTransform
from pyiceberg.types import DateType, DoubleType, NestedField, StringType

from sdde import pgcapture as pg
from sdde.capture.iceberg import open_catalog
from sdde.rowaccess import attempt

SQL = pg.ROOT / "sql" / "patterns" / "p25"
DAY1, DAY2 = "2026-03-01", "2026-03-02"
# guard -> (file or card, text to replace, replacement)
MUTATIONS = {
    "every_batch_row": ("load", "\nJOIN new_key AS n ON n.ride_id = o.ride_id", ""),
    "no_key_pk": ("schema", "(ride_id text PRIMARY KEY, ride_day", "(ride_id text, ride_day"),
    "split_halves": (
        "load",
        "INSERT INTO ride_route (",
        "COMMIT;\nBEGIN;\nINSERT INTO ride_route (",
    ),
    "no_loader_lock": (
        "load",
        "SELECT pg_advisory_xact_lock_shared(2500, ride_day - DATE '2026-01-01')",
        "SELECT 1",
    ),
    "days_in_batch": (
        "schema",
        "DELETE FROM rides WHERE ride_day = d;",
        "DELETE FROM rides WHERE ride_day IN "
        "(SELECT ride_day FROM ride_in WHERE batch_id = ready.batch_id);",
    ),
    "no_input_condition": (
        "schema",
        "IF NOT FOUND THEN RETURN 'no input'; END IF;",
        "IF NOT FOUND THEN ready.version := 1; END IF;",
    ),
    "no_replace_lock": (
        "schema",
        "    PERFORM pg_advisory_xact_lock(2500, d - DATE '2026-01-01');\n",
        "",
    ),
    "delete_keys": (
        "schema",
        "    INSERT INTO ride_keys\n",
        "    DELETE FROM ride_keys WHERE ride_day = d;\n    INSERT INTO ride_keys\n",
    ),
    "days_from_rows": (
        "schema",
        "SELECT g::date FROM generate_series(today, today + 7, interval '1 day') AS g",
        "SELECT DISTINCT ride_day FROM ride_in WHERE ride_day >= today",
    ),
    "no_repair_lock": ("repair", "LOCK TABLE rides IN ACCESS EXCLUSIVE MODE;\n", ""),
    "no_cutoff_load": ("load", "\n      AND ride_day >= (SELECT keep_from FROM retention)", ""),
    "no_cutoff_correct": (
        "correct",
        "IF EXISTS (SELECT 1 FROM retention",
        "IF false AND EXISTS (SELECT 1 FROM retention",
    ),
    "no_cutoff_replace": ("schema", "THEN RETURN 'retired'; END IF;", "THEN NULL; END IF;"),
    "no_close_lock": ("close_day", "pg_advisory_xact_lock(2500, d - DATE '2026-01-01')", "d"),
    "routes_while_attached": ("drop_routes", "inhparent = 'rides'::regclass", "inhparent = 0"),
    "routes_under_rides": (
        "drop_routes",
        "NOT EXISTS (SELECT 1 FROM rides WHERE ride_day = DATE '2026-03-01')",
        "true",
    ),
}
# no_key_order: one of two loaders takes its keys the other way. iceberg_*: the table has no spec.
GUARDS = (*MUTATIONS, "no_key_order", "iceberg_unpartitioned")


class P25:
    def __init__(self, admin: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        self.admin, self.drop, self.cards = admin, drop, pg.steps(SQL / "cards.sql")
        self.schema = (SQL / "001_schema.sql").read_text(encoding="utf-8")
        if drop in MUTATIONS:
            name, old, new = MUTATIONS[drop]
            text = self.schema if name == "schema" else self.cards[name]
            assert old in text, drop
            if name == "schema":
                self.schema = text.replace(old, new)
            else:
                self.cards[name] = text.replace(old, new)
        self.ran: dict[str, dict[str, Any]] = {}

    # --- helpers ---------------------------------------------------------------------------------

    def run(self, statement: str, params: Any = None) -> list[list[Any]]:
        return pg.query(self.admin, statement, params)

    def one(self, statement: str) -> Any:
        return self.run(statement)[0][0]

    def reset(self, seeded: bool = True) -> None:
        self.admin.execute(cast("LiteralString", self.schema))
        if seeded:
            self.run("INSERT INTO rides SELECT ride_id, ride_day, rider_id, fare FROM seed")
            self.run("INSERT INTO ride_route SELECT ride_id, ride_day, route FROM seed")
            self.run(
                "INSERT INTO ride_keys SELECT ride_id, ride_day, "
                "ride_hash(ride_day, rider_id, fare, route) FROM seed"
            )

    def send(self, text: str, conn: pg.Conn | None = None) -> dict[str, Any]:
        """The text in one message, as a SQL client sends it: each result set, or the error."""
        conn = conn or self.admin
        try:
            cur = conn.execute(cast("LiteralString", text))
            results: list[Any] = []
            while True:
                if cur.description:
                    results.append([[pg.plain(v) for v in r] for r in cur.fetchall()])
                if not cur.nextset():
                    break
            return {"results": results}
        except psycopg.Error as exc:
            with suppress(psycopg.Error):
                conn.execute("ROLLBACK")
            return {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}

    def card(self, name: str, conn: pg.Conn | None = None) -> dict[str, Any]:
        out = {"sql": self.cards[name]} | self.send(self.cards[name], conn)
        self.ran.setdefault(name, out)  # the first run of each card is the one recorded
        return out

    def stage(self, batch: str, *rows: tuple[str, str, int]) -> None:
        for ride_id, day, fare in rows:
            self.run(
                "INSERT INTO ride_in VALUES (%s, %s, %s, 'r001', %s, 'route')",
                [batch, ride_id, day, fare],
            )

    def stage_seed_day2(self, batch: str) -> None:
        self.run("INSERT INTO ride_in SELECT %s, * FROM seed WHERE ride_day = %s", [batch, DAY2])

    def ready(self, number: int, batch: str) -> None:
        self.run(
            "INSERT INTO day_input VALUES (%s, %s, %s) ON CONFLICT (ride_day) "
            "DO UPDATE SET version = excluded.version, batch_id = excluded.batch_id",
            [DAY2, number, batch],
        )

    def loader(self, batch: str) -> str:
        return self.cards["load"].replace("'b1'", f"'{batch}'")

    def held(self, out: dict[str, Any]) -> Any:
        return [r[0] for r in out["results"][-1]] if "results" in out else out

    def load(self, batch: str, conn: pg.Conn | None = None) -> Any:
        if batch == "b1":
            return self.held(self.card("load", conn))
        return self.held(self.send(self.loader(batch), conn))

    def sizes(self, day: str = "") -> list[int]:
        where = f" WHERE ride_day = '{day}'" if day else ""
        return [
            self.one(f"SELECT count(*) FROM {t}{where}")
            for t in ("rides", "ride_route", "ride_keys")
        ]

    def blocked(self, conn: pg.Conn, done: Future[Any]) -> Any:
        """The lock `conn` waits for and who holds it, or "finished" when it never waited."""
        sql = "SELECT locktype, pg_blocking_pids(pid) FROM pg_locks WHERE pid = %s AND NOT granted"
        with suppress(RuntimeError, psycopg.Error):
            rows = pg.wait_until(lambda: self.run(sql, [conn.info.backend_pid]), done)
            return {"locktype": rows[0][0], "blockers": rows[0][1]}
        return "finished"

    def duel(self, head: str, second: str, tail: str = "COMMIT") -> tuple[Any, dict[str, Any]]:
        """Session A sends `head` and holds; B sends `second`; A sends `tail`."""
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            self.send(head, a)
            done = pool.submit(self.send, second, b)
            waiting = self.blocked(b, done)
            if waiting != "finished":
                waiting = {
                    "locktype": waiting["locktype"],
                    "blocked_by_first": a.info.backend_pid in waiting["blockers"],
                }
            self.send(tail, a)
            return waiting, done.result(timeout=30)

    # --- layouts and keys ------------------------------------------------------------------------

    def reads(self, table: str, where: str, setup: str = "") -> dict[str, Any]:
        """Leaves named by EXPLAIN (FORMAT JSON), and the rows the same query returns."""
        query = f"SELECT ride_id FROM {table} WHERE {where}"
        if setup:
            self.run(setup)
        plan = self.one(f"EXPLAIN (COSTS OFF, FORMAT JSON) {query}")[0]["Plan"]
        rows = len(self.run(query))
        self.admin.execute("RESET enable_partition_pruning")
        return {"leaves": leaves(plan), "rows": rows, "plan": plan}

    def layouts(self) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
        self.reset()
        self.card("layouts")
        for table in ("ride_r", "ride_h", "ride_rh"):
            self.run(f"INSERT INTO {table} SELECT * FROM seed")
        self.run("ANALYZE")
        day, rider = f"ride_day = DATE '{DAY1}'", "rider_id = 'r007'"
        out: dict[str, Any] = {
            "range": {"day": self.reads("ride_r", day), "rider": self.reads("ride_r", rider)},
            "hash": {"day": self.reads("ride_h", day), "rider": self.reads("ride_h", rider)},
            "both": {
                "day": self.reads("ride_rh", day),
                "rider": self.reads("ride_rh", rider),
                "day_and_rider": self.reads("ride_rh", f"{day} AND {rider}"),
            },
            "wrapped_day": self.reads("ride_r", f"to_char(ride_day, 'YYYY-MM-DD') = '{DAY1}'"),
            "pruning_off": self.reads("ride_r", day, "SET enable_partition_pruning = off"),
        }
        out["hash"]["bucket_of_r007"] = [
            r[0]
            for r in self.run(
                "SELECT g FROM generate_series(0, 3) AS g WHERE "
                "satisfies_hash_partition('ride_h'::regclass, 4, g, 'r007'::text)"
            )
        ]
        self.run("SET plan_cache_mode = force_generic_plan")
        self.run("PREPARE by_day (date) AS SELECT ride_id FROM ride_r WHERE ride_day = $1")
        plan = self.one(
            "EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, FORMAT JSON) "
            f"EXECUTE by_day('{DAY1}')"
        )[0]["Plan"]
        out["generic_plan"] = {
            "subplans_removed": plan.get("Subplans Removed"),
            "leaves": leaves(plan),
            "rows": len(self.run(f"EXECUTE by_day('{DAY1}')")),
            "plan": plan,
        }
        self.run("DEALLOCATE by_day")
        self.run("RESET plan_cache_mode")
        self.card("read_day_and_rider")

        before = dict(self.card("rows_per_bucket")["results"][0])
        self.run(
            "INSERT INTO ride_h SELECT 'd' || g, DATE '2026-03-01' + g % 3, 'depot', 5, '' "
            "FROM generate_series(1, 200) AS g"
        )
        skew = {
            "before": before,
            "after": dict(self.send(self.cards["rows_per_bucket"])["results"][0]),
        }

        keys: dict[str, Any] = {
            "id_only": attempt(
                self.admin,
                "CREATE TABLE k (ride_id text PRIMARY KEY, ride_day date) "
                "PARTITION BY RANGE (ride_day)",
            ),
            "nested_without_rider": attempt(
                self.admin, "ALTER TABLE ride_rh ADD PRIMARY KEY (ride_id, ride_day)"
            ),
            "nested_with_both": attempt(
                self.admin, "ALTER TABLE ride_rh ADD PRIMARY KEY (ride_id, ride_day, rider_id)"
            ),
        }
        self.reset(seeded=False)
        for d in (DAY1, DAY2):
            self.run("INSERT INTO rides VALUES ('x1', %s, 'r001', 5)", [d])
        keys["moved_day_rows"] = self.one("SELECT count(*) FROM rides WHERE ride_id = 'x1'")
        keys["duplicates"] = self.card("duplicates")["results"][0]
        return out, skew, keys

    # --- loads -----------------------------------------------------------------------------------

    def state(self, held: Any) -> dict[str, Any]:
        rides, routes, keys = self.sizes()
        return {"rides": rides, "routes": routes, "keys": keys, "held": held}

    def loads(self) -> tuple[dict[str, Any], dict[str, Any]]:
        self.reset(seeded=False)
        self.stage("b1", ("x1", DAY1, 10), ("x2", DAY1, 20))
        self.stage("b2", ("x1", DAY2, 10))
        self.stage("b3", ("x1", DAY1, 99))
        self.stage("b4", ("x3", DAY1, 30), ("x3", DAY1, 30))
        self.stage("b5", ("x4", DAY1, 40), ("x4", DAY2, 40))
        names = (
            "first",
            "again",
            "changed_day",
            "changed_payload",
            "same_row_twice",
            "two_days_in_one_batch",
        )
        batches = ("b1", "b1", "b2", "b3", "b4", "b5")
        out = {n: self.state(self.load(b)) for n, b in zip(names, batches, strict=True)}

        self.reset(seeded=False)
        self.stage("b1", ("x1", DAY1, 10), ("x2", DAY1, 20))
        card = self.cards["load"]
        with pg.session() as conn:  # closed without COMMIT: the crash
            self.send(card[: card.index("INSERT INTO ride_route (")], conn)
            self.send("ROLLBACK", conn)
        rides, routes, keys = self.sizes()
        aborted: dict[str, Any] = {"rides": rides, "routes": routes, "keys": keys}
        with pg.session() as conn:
            self.send(card, conn)
        aborted["rerun"] = self.sizes()
        return out, aborted

    def races(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for name, other in (("same_row", DAY1), ("other_day", DAY2)):
            self.reset(seeded=False)
            self.stage("a", ("x9", DAY1, 10))
            self.stage("b", ("x9", other, 10))
            open_load = self.loader("a").removesuffix("COMMIT;")
            waiting, second = self.duel(open_load, self.loader("b"))
            kind = waiting if waiting == "finished" else waiting["locktype"]
            out[name] = {"waiting": kind} | self.state(self.held(second))
        out["key_order"] = self.key_order()
        return out

    def key_order(self) -> dict[str, Any]:
        """Both loaders queue on the first key; neither may already hold the second."""
        self.reset(seeded=False)
        self.stage("a", ("k1", DAY1, 10), ("k2", DAY1, 20))
        self.stage("b", ("k2", DAY1, 20), ("k1", DAY1, 10))
        second = self.loader("b")
        if self.drop == "no_key_order":
            second = second.replace("    ORDER BY ride_id\n", "    ORDER BY ride_id DESC\n")
            assert second != self.loader("b")
        claim = "INSERT INTO ride_keys VALUES ('{}', '2026-03-01', 'probe')"
        with (
            pg.session() as blocker,
            pg.session() as a,
            pg.session() as b,
            pg.session() as probe,
            ThreadPoolExecutor(max_workers=2) as pool,
        ):
            self.send("BEGIN; " + claim.format("k1"), blocker)
            runs = []
            for conn, text in ((a, self.loader("a")), (b, second)):
                runs.append(pool.submit(self.send, text, conn))
                self.blocked(conn, runs[-1])
            probe.execute("SET lock_timeout = '500ms'")
            free = "sqlstate" not in self.send(f"BEGIN; {claim.format('k2')}; ROLLBACK", probe)
            blocker.execute("ROLLBACK")
            results = [r.result(timeout=30) for r in runs]
        return {
            "second_key_free_while_both_wait": free,
            "errors": [r["message"] for r in results if "sqlstate" in r],
            "rides": self.sizes()[0],
        }

    def correction(self) -> dict[str, Any]:
        self.reset(seeded=False)
        self.stage("b1", ("x1", DAY1, 10))
        self.stage("fix1", ("x1", DAY2, 10))
        self.load("b1")
        self.card("correct")
        after = self.run(
            "SELECT r.ride_id, r.ride_day, 1, (SELECT count(*)::int FROM ride_route AS t "
            "WHERE t.ride_day = r.ride_day) FROM rides AS r"
        )
        rerun = self.send(self.cards["correct"])
        old_file_held = self.load("b1")
        # A deleted ride keeps its key; a late correction must not bring it back.
        self.reset(seeded=False)
        self.stage("b1", ("x1", DAY1, 10))
        self.stage("fix1", ("x1", DAY2, 10))
        self.load("b1")
        self.run("DELETE FROM ride_route WHERE ride_id = 'x1'")
        self.run("DELETE FROM rides WHERE ride_id = 'x1'")
        deleted = self.send(self.cards["correct"])
        after_delete = {"message": deleted.get("message", ""), "rides": self.sizes()[0]}
        return {
            "after": after,
            "rerun": rerun,
            "old_file_held": old_file_held,
            "after_delete": after_delete,
        }

    # --- replace ---------------------------------------------------------------------------------

    def replaced(self) -> Any:
        out = self.card("replace")
        return out["results"][0][0][0] if "results" in out else out["message"]

    def day2(self) -> dict[str, Any]:
        rides, _, keys = self.sizes(DAY2)
        applied = self.run("SELECT version FROM day_applied WHERE ride_day = %s", [DAY2])
        return {"rows": rides, "keys": keys, "version": applied[0][0] if applied else None}

    def call(self) -> Any:
        out = self.send(self.cards["replace"])
        return out["results"][0][0][0] if "results" in out else out["message"]

    def snapshot(self) -> list[Any]:
        return self.run(
            "SELECT md5(concat((SELECT string_agg(t::text, ',' ORDER BY ride_id) FROM rides t), "
            "(SELECT string_agg(t::text, ',' ORDER BY ride_id) FROM ride_route t), "
            "(SELECT string_agg(t::text, ',' ORDER BY ride_id) FROM ride_keys t), "
            "(SELECT string_agg(t::text, ',' ORDER BY ride_day) FROM day_applied t)))"
        )

    def replace(self) -> dict[str, Any]:
        self.reset()
        self.stage_seed_day2("orig")
        self.card("overwrite_present_days")
        out: dict[str, Any] = {"present_days_empty_batch": self.sizes(DAY2)[0]}
        out["missing_input"] = {"result": self.replaced(), "rows": self.sizes(DAY2)[0]}
        self.ran.pop("replace")  # the recorded card run is the one that replaces
        self.ready(2, "empty")
        out["empty"] = {"result": self.replaced()} | self.day2()
        out["identical_retry"] = {"result": self.call()}
        for name, number in (("older", 1), ("same_version_other_data", 2)):
            self.ready(number, "orig")
            result = self.call()
            state = self.day2()
            out[name] = {"result": result, "rows": state["rows"], "version": state["version"]}

        held = self.load("orig")
        out["old_file"] = {"rows": self.sizes(DAY2)[0], "held": held}
        for name, batch, row in (
            ("removed_id_on_an_open_day", "moved_x", ("x100", "2026-03-03", 5)),
            ("new_id_on_the_closed_day", "late1", ("n1", DAY2, 5)),
        ):
            self.stage(batch, row)
            before = self.sizes()[0]
            held = self.load(batch)
            out[name] = {"written": self.sizes()[0] - before, "held": held}

        self.stage("bad", ("x000", DAY2, 5))  # stored under 2026-03-01
        self.ready(3, "bad")
        before = self.snapshot()
        error = self.send(self.cards["replace"])
        out["other_day_id"] = {"error": error, "unchanged": before == self.snapshot()}

        self.reset()
        self.stage_seed_day2("orig")
        self.ready(2, "orig")
        before = self.snapshot()
        self.send("BEGIN; " + self.cards["replace"] + " ROLLBACK")
        out["aborted"] = {"unchanged": before == self.snapshot()}
        out["aborted"]["rerun"] = self.call()

        self.reset()
        self.stage_seed_day2("orig")
        self.ready(2, "orig")
        waiting, second = self.duel("BEGIN; " + self.cards["replace"], self.cards["replace"])
        rides, routes, _ = self.sizes(DAY2)
        out["two_at_once"] = {
            "waiting": waiting,
            "results": ["replaced", second.get("results", [[[second.get("message")]]])[0][0][0]],
            "rides": rides,
            "routes": routes,
        }

        self.reset()
        self.stage_seed_day2("orig")
        self.stage("late2", ("n2", DAY2, 5))
        self.ready(2, "orig")
        waiting, second = self.duel("BEGIN; " + self.cards["replace"], self.loader("late2"))
        out["loader_during"] = {
            "waiting": waiting,
            "rides": self.sizes(DAY2)[0],
            "held": self.held(second),
        }
        return out

    # --- missing partitions, default, job --------------------------------------------------------

    def where(self, *ids: str) -> list[Any]:
        return self.run(
            "SELECT ride_id, tableoid::regclass::text FROM rides WHERE ride_id = ANY(%s) "
            "ORDER BY ride_id",
            [list(ids)],
        )

    def with_default(self) -> None:
        self.reset()
        self.run("CREATE TABLE rides_default PARTITION OF rides DEFAULT")
        self.run("INSERT INTO rides VALUES ('n4', '2026-03-04', 'r001', 5)")

    def partitions(self) -> tuple[dict[str, Any], dict[str, Any]]:
        self.reset()
        error = attempt(
            self.admin,
            "INSERT INTO rides VALUES ('n3', '2026-03-01', 'r001', 5), "
            "('n4', '2026-03-04', 'r001', 5)",
        )
        out: dict[str, Any] = {"no_partition": {"error": error, "rows_after": self.sizes()[0]}}
        self.with_default()
        out["default_takes"] = self.where("n4")
        out["create_over_default"] = attempt(
            self.admin,
            "CREATE TABLE rides_20260304 PARTITION OF rides "
            "FOR VALUES FROM ('2026-03-04') TO ('2026-03-05')",
        )
        return out, self.repair()

    def repair(self) -> dict[str, Any]:
        self.with_default()
        card = self.cards["repair"]
        cut = card.index("DO $$")
        head, tail = card[:cut], card[cut:]
        with pg.session() as conn:
            self.send(head, conn)
            self.send("ROLLBACK", conn)
        out: dict[str, Any] = {
            "aborted": {
                "rows": self.where("n4"),
                "partition": self.one("SELECT to_regclass('rides_20260304') IS NOT NULL"),
            },
            "before": self.where("n4", "n5"),
        }
        late = "INSERT INTO rides VALUES ('n5', '2026-03-04', 'r001', 5)"
        out["waiting"], _ = self.duel(head, late, tail)
        out["after"] = self.where("n4", "n5")
        moved = 0
        if self.one("SELECT to_regclass('rides_default') IS NOT NULL"):
            moved = self.one("SELECT count(*) FROM rides_default")
        self.card("repair")
        out["second_run"] = {"moved": moved, "rows": len(self.where("n4", "n5"))}
        self.with_default()
        self.run("CREATE TABLE rides_20260304 (LIKE rides)")  # right name, not attached
        out["impostor"] = self.send(card)
        return out

    def job(self) -> dict[str, Any]:
        call = "SELECT make_days(DATE '2026-03-04')"
        self.reset()
        out: dict[str, Any] = {"first": self.one(call), "second": self.one(call)}
        out["partitions"] = [
            r[0]
            for r in self.run(
                "SELECT inhrelid::regclass::text FROM pg_inherits "
                "WHERE inhparent = 'rides'::regclass ORDER BY 1"
            )
        ]
        bound = self.run(
            "SELECT pg_get_expr(relpartbound, oid) FROM pg_class "
            "WHERE oid = to_regclass('rides_20260306')"
        )
        out["empty_day_bound"] = bound[0][0] if bound else None
        attempt(self.admin, "INSERT INTO rides VALUES ('n6', '2026-03-06', 'r001', 5)")
        out["routed_to"] = self.where("n6")
        self.reset()
        waiting, second = self.duel(f"BEGIN; {call}", call)
        made = second["results"][0][0][0] if "results" in second else second["message"]
        total = self.one("SELECT count(*) FROM pg_inherits WHERE inhparent = 'rides'::regclass")
        out["two_sessions"] = {"waiting": waiting, "created": [total - 3, made]}
        self.reset()
        self.run("CREATE TABLE rides_20260305 (LIKE rides)")
        out["impostor"] = self.send(call)
        self.reset()
        self.card("attach")
        return out

    # --- detach and retention --------------------------------------------------------------------

    def partition_state(self) -> str:
        return self.card("partition_state")["results"][0][0][0]

    def interrupt_detach(self) -> None:
        """A reader holds the parent, the concurrent detach waits for it and is cancelled."""
        with pg.session() as reader, pg.session() as job, ThreadPoolExecutor(max_workers=1) as pool:
            self.send("BEGIN; SELECT count(*) FROM rides", reader)
            done = pool.submit(self.send, self.cards["detach_concurrently"], job)
            assert self.blocked(job, done) != "finished"
            self.run("SELECT pg_cancel_backend(%s)", [job.info.backend_pid])
            self.ran.setdefault("interrupted", done.result(timeout=30))
            self.send("COMMIT", reader)

    def retain(self) -> dict[str, Any]:
        """The retention job for one expired day: close it, take the detach steps its state still
        needs, then delete its route rows (the card deletes nothing while the rides are there)."""
        self.card("close_day")
        steps = {
            "attached": self.cards["detach_concurrently"],
            "detach pending": self.cards["detach_finalize"],
            "detached": "DROP TABLE rides_20260301",
        }
        found = state = self.partition_state()
        for _ in steps:
            if state == "gone":
                break
            self.send(steps[state])
            state = self.partition_state()
        self.card("drop_routes")
        return {"found": found, "end": state, "routes": self.sizes(DAY1)[1]}

    def detach(self) -> dict[str, Any]:
        self.reset()
        out: dict[str, Any] = {"in_transaction": self.card("detach_in_transaction")}
        self.run("CREATE TABLE rides_default PARTITION OF rides DEFAULT")
        out["with_default"] = self.send(self.cards["detach_concurrently"])
        self.run("DROP TABLE rides_default")
        self.card("detach_concurrently")
        out["plain_concurrent"] = self.partition_state()
        restarts: dict[str, Any] = {}
        for start in ("attached", "detach pending", "detached", "gone"):
            self.reset()
            if start == "detach pending":
                self.interrupt_detach()
            elif start == "detached":
                self.send(self.cards["detach_concurrently"])
            elif start == "gone":
                self.run("DROP TABLE rides_20260301")
            restarts[start] = self.retain()
        out["interrupted"] = self.ran.pop("interrupted")
        out["restarts"] = restarts
        self.reset()
        self.run("CREATE TABLE rides_default PARTITION OF rides DEFAULT")
        out["refused"] = self.retain()  # no concurrent detach with a default partition
        self.reset()
        self.interrupt_detach()
        self.ran.pop("interrupted")
        self.card("drop_routes")
        out["routes_while_pending"] = self.sizes(DAY1)[1]
        self.reset(seeded=False)  # a day with no partition of its own: its ride sits in the default
        self.run("DROP TABLE rides_20260301")
        self.run("CREATE TABLE rides_default PARTITION OF rides DEFAULT")
        self.run("INSERT INTO rides VALUES ('n1', %s, 'r001', 5)", [DAY1])
        self.run("INSERT INTO ride_route VALUES ('n1', %s, 'route')", [DAY1])
        self.card("drop_routes")
        out["routes_of_rides_in_default"] = self.sizes(DAY1)[1]
        self.reset()
        self.interrupt_detach()
        self.ran.pop("interrupted")
        self.card("detach_finalize")
        self.run("DROP TABLE rides_20260301")
        self.run("INSERT INTO ride_in SELECT 'old', * FROM seed WHERE ride_day = %s", [DAY1])
        before = self.sizes()[0]
        held = self.load("old")
        out["replay_after_drop"] = {"written": self.sizes()[0] - before, "held": held}
        return out

    def retired(self) -> dict[str, Any]:
        """Writes aimed at a day behind the retention cutoff, and the day lock around moving it."""
        self.reset()
        self.run("CREATE TABLE rides_default PARTITION OF rides DEFAULT")
        self.card("close_day")
        self.run("ALTER TABLE rides DETACH PARTITION rides_20260301")  # plain: there is a default
        self.run("DROP TABLE rides_20260301")
        self.card("drop_routes")
        self.stage("late", ("n9", DAY1, 5))
        before = self.sizes()
        held = self.load("late")
        out: dict[str, Any] = {
            "unseen_id": {
                "held": held,
                "written": [now - was for now, was in zip(self.sizes(), before, strict=True)],
                "default_rows": self.one("SELECT count(*) FROM rides_default"),
            }
        }

        self.reset(seeded=False)
        self.stage("b1", ("x1", DAY1, 10))
        self.stage("fix1", ("x1", DAY2, 10))
        self.load("b1")
        self.send(self.cards["close_day"])
        before = self.snapshot()
        error = self.send(self.cards["correct"])
        out["correction"] = {
            "message": error.get("message", ""),
            "unchanged": before == self.snapshot(),
        }

        self.reset()
        self.send(self.cards["close_day"])
        self.run("INSERT INTO day_input VALUES (%s, 1, 'empty')", [DAY1])
        out["replace"] = {
            "result": self.one(f"SELECT replace_day(DATE '{DAY1}')"),
            "rows": self.sizes(DAY1)[0],
        }

        cutoff = "SELECT keep_from FROM retention"
        self.reset(seeded=False)
        self.stage("a", ("n7", DAY1, 10))
        open_load = self.loader("a").removesuffix("COMMIT;")
        waiting, _ = self.duel(open_load, self.cards["close_day"])
        out["close_waits_for_load"] = {
            "waiting": waiting,
            "rides": self.sizes(DAY1)[0],
            "keep_from": self.one(cutoff),
        }
        self.reset(seeded=False)
        self.stage("b", ("n8", DAY1, 10))
        closing = self.cards["close_day"].removesuffix("COMMIT;")
        waiting, second = self.duel(closing, self.loader("b"))
        out["load_waits_for_close"] = {
            "waiting": waiting,
            "rides": self.sizes(DAY1)[0],
            "held": self.held(second),
        }
        return out

    # --- vertical split --------------------------------------------------------------------------

    def split(self) -> dict[str, Any]:
        self.reset(seeded=False)
        long_route = (
            "(SELECT string_agg(md5(ride_id || ':' || i), '') FROM generate_series(1, {}) i)"
        )
        out: dict[str, Any] = {}
        for name, route in (("inline", "route"), ("out_of_line", long_route.format(250))):
            self.run("TRUNCATE ride_wide, ride_core")
            self.run(f"INSERT INTO ride_wide SELECT ride_id, ride_day, fare, {route} FROM seed")
            self.run("INSERT INTO ride_core SELECT ride_id, ride_day, fare FROM seed")
            self.run("VACUUM (ANALYZE) ride_wide")
            self.run("VACUUM (ANALYZE) ride_core")
            case: dict[str, Any] = {
                "route_bytes": self.one("SELECT max(pg_column_size(route)) FROM ride_wide"),
                "heap_bytes": self.one("SELECT pg_relation_size('ride_wide')"),
                "toast_bytes": self.one(
                    "SELECT pg_relation_size(reltoastrelid) FROM pg_class "
                    "WHERE oid = 'ride_wide'::regclass"
                ),
                "sum": self.one("SELECT sum(fare) FROM ride_wide"),
            }
            for label, query in (
                ("wide_buffers", "SELECT sum(fare) FROM ride_wide"),
                ("core_buffers", "SELECT sum(fare) FROM ride_core"),
                ("wide_reading_route_buffers", "SELECT sum(length(route)) FROM ride_wide"),
            ):
                plan = self.one(f"EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON) {query}")[0][
                    "Plan"
                ]
                case[label] = plan["Shared Hit Blocks"] + plan["Shared Read Blocks"]
            out[name] = case
        self.card("split_read")
        return out

    def capture(self) -> dict[str, Any]:
        self.reset()
        out: dict[str, Any] = {
            "isolation": self.one("SHOW transaction_isolation"),
            "fixture": dict(
                zip(
                    ("rides", "days", "riders", "fare"),
                    self.run(
                        "SELECT count(*), count(DISTINCT ride_day), count(DISTINCT rider_id), "
                        "sum(fare) FROM seed"
                    )[0],
                    strict=True,
                )
            ),
        }
        out["layouts"], out["skew"], out["keys"] = self.layouts()
        out["load"], out["load_aborted"] = self.loads()
        out["race"] = self.races()
        out["correction"] = self.correction()
        out["replace"] = self.replace()
        out["partitions"], out["repair"] = self.partitions()
        out["job"] = self.job()
        out["detach"] = self.detach()
        out["retired"] = self.retired()
        out["split"] = self.split()
        out["iceberg"] = iceberg(self.drop == "iceberg_unpartitioned")
        return out | {"cards": self.ran}


def leaves(plan: dict[str, Any]) -> list[str]:
    nodes: list[dict[str, Any]] = [plan]
    for node in nodes:  # grows while walked: every node of the tree once
        nodes += node.get("Plans", [])
    return sorted(n["Relation Name"] for n in nodes if "Relation Name" in n)


# --- PyIceberg -----------------------------------------------------------------------------------

SCHEMA = Schema(
    NestedField(1, "ride_id", StringType()),
    NestedField(2, "ride_day", DateType()),
    NestedField(3, "rider_id", StringType()),
    NestedField(4, "fare", DoubleType()),
)
SPEC = PartitionSpec(
    PartitionField(source_id=2, field_id=1000, transform=DayTransform(), name="ride_day_day"),
    PartitionField(source_id=3, field_id=1001, transform=BucketTransform(4), name="rider_bucket"),
)
FILTERS: dict[str, Any] = {
    "all": AlwaysTrue(),
    "rider": EqualTo("rider_id", "r007"),  # pyright: ignore[reportCallIssue]
    "day": EqualTo("ride_day", DAY1),  # pyright: ignore[reportCallIssue]
    "day_and_rider": And(EqualTo("ride_day", DAY1), EqualTo("rider_id", "r007")),  # pyright: ignore[reportCallIssue]
}


def rides(prefix: str) -> Any:
    """The same 300 rides as the PostgreSQL fixture; `prefix` keeps the second append's ids new."""
    return pa.Table.from_pylist(
        [
            {
                "ride_id": f"{prefix}{n:03d}",
                "ride_day": date(2026, 3, 1) + timedelta(days=n // 100),
                "rider_id": f"r{n % 50 + 1:03d}",
                "fare": float(5 + n % 20),
            }
            for n in range(300)
        ],
        schema=SCHEMA.as_arrow(),
    )


def plans(table: Any, partitioned: bool) -> dict[str, Any]:
    table.refresh()
    out: dict[str, Any] = {}
    for name, row_filter in FILTERS.items():
        scan = table.scan(row_filter=row_filter)
        files: list[dict[str, Any]] = []
        for task in scan.plan_files():
            found: dict[str, Any] = {"bounds": len(task.file.lower_bounds or {})}
            if partitioned:
                day = date(1970, 1, 1) + timedelta(days=task.file.partition[0])
                found |= {"day": day.isoformat(), "bucket": task.file.partition[1]}
            files.append(found)
        rows = scan.to_arrow()
        ids = ",".join(sorted(rows.column("ride_id").to_pylist()))
        out[name] = {
            "files": sorted(files, key=lambda f: (f.get("day", ""), f.get("bucket", 0))),
            "rows": rows.num_rows,
            "riders": len(set(rows.column("rider_id").to_pylist())),
            "days": sorted(d.isoformat() for d in set(rows.column("ride_day").to_pylist())),
            "ids_sha256": hashlib.sha256(ids.encode()).hexdigest(),
        }
    return out


def iceberg(unpartitioned: bool) -> dict[str, Any]:
    none = {"write.metadata.metrics.default": "none"}
    shapes: tuple[tuple[str, bool, dict[str, str]], ...] = (
        ("metrics_on", True, {}),
        ("metrics_off", True, none),
        ("flat_metrics_off", False, none),
    )
    out: dict[str, Any] = {"pyiceberg": version("pyiceberg")}
    with tempfile.TemporaryDirectory() as directory, open_catalog(Path(directory)) as catalog:
        catalog.create_namespace_if_not_exists("p25")
        for name, partitioned, properties in shapes:
            spec = SPEC if partitioned and not unpartitioned else PartitionSpec()
            table = catalog.create_table(
                f"p25.{name}", SCHEMA, partition_spec=spec, properties=properties
            )
            states: dict[str, Any] = {}
            for state, prefix in (("after_first_append", "x"), ("after_second_append", "y")):
                table.append(rides(prefix))
                states[state] = plans(table, partitioned and not unpartitioned)
            out[name] = states
    return out


def capture(conn: psycopg.Connection[Any], drop: str = "") -> dict[str, Any]:
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))}
    return {"sql": sql} | P25(conn, drop).capture()
