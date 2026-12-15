"""P28 constraints at write on PostgreSQL 16, delta-rs and PyIceberg: the cases of
content/claims/p28.md. The printable SQL is sql/patterns/p28/cards.sql. `drop` removes one guard."""

import tempfile
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
from importlib.metadata import version
from pathlib import Path
from typing import Any, cast

from deltalake import DeltaTable, write_deltalake
from pyiceberg.schema import Schema
from pyiceberg.types import NestedField, StringType

from sdde import cardrun
from sdde import pgcapture as pg
from sdde.capture.iceberg import open_catalog

pa: Any = import_module("pyarrow")  # pyarrow ships no type stubs
SQL = pg.ROOT / "sql" / "patterns" / "p28"
LOAD = "load_function"

# guard -> [(card, text to replace, replacement)]
MUTATIONS = {
    "update_on_conflict": [
        (
            LOAD,
            "ON CONFLICT (ride_id) DO NOTHING;",
            "ON CONFLICT (ride_id) DO UPDATE\n            SET rider_id = excluded.rider_id, "
            "ride_day = excluded.ride_day, fare = excluded.fare;",
        )
    ],
    "catch_every_error": [
        (
            LOAD,
            "IF left(SQLSTATE, 2) NOT IN ('22', '23') THEN\n                RAISE;\n"
            "            END IF;\n            ",
            "",
        )
    ],
    "no_ride_order": [(LOAD, "ORDER BY ride_id, row_num LOOP", "ORDER BY row_num LOOP")],
    "no_reject_key": [
        (
            "schema",
            "now(),\n    PRIMARY KEY (batch_id, row_num)\n);",
            "now()\n);",
        ),
        (
            LOAD,
            "\n            ON CONFLICT (batch_id, row_num) DO UPDATE\n"
            "                SET code = excluded.code, reason = excluded.reason;",
            ";",
        ),
    ],
    "old_reason_kept": [
        (
            LOAD,
            "DO UPDATE\n                SET code = excluded.code, reason = excluded.reason;",
            "DO NOTHING;",
        )
    ],
    "no_strict_read": [(LOAD, "INTO STRICT kept", "INTO kept")],
    "no_reject_limit": [(LOAD, "IF staged > 0 AND rejected", "IF false AND rejected")],
}
ENGINE_GUARDS = ("delta_without_constraint", "iceberg_optional_field")
GUARDS = (*MUTATIONS, *ENGINE_GUARDS)

# ride_id, rider, day, fare as text: batch b1 of the sheet, rows 1 to 10
B1 = [
    ("x100", "r001", "2026-03-02", "8.50"),
    ("x101", "r002", "2026-03-02", "-3"),
    ("x102", "r999", "2026-03-02", "7"),
    ("x103", None, "2026-03-02", "7"),
    ("x104", "r003", "2026-02-30", "7"),
    ("x105", "r004", "2026-03-02", "abc"),
    ("x106", "r005", "2026-03-02", "NaN"),
    ("x100", "r001", "2026-03-02", "8.50"),
    ("x001", "r001", "2026-03-01", "99"),
    ("x107", "r006", "2026-03-02", "3.999"),
]

# A test trigger: each session stops after a row it inserted, so two loads overlap.
PAUSE = """
CREATE FUNCTION pause() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_sleep(2); RETURN NULL; END $$;
CREATE TRIGGER pause AFTER INSERT ON rides FOR EACH ROW EXECUTE FUNCTION pause();
"""
# A test trigger on one ride: {body} raises a non-data error or swallows the row.
ON_X103 = """
CREATE FUNCTION on_x103() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.ride_id = 'x103' THEN {body}; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER on_x103 BEFORE INSERT ON rides FOR EACH ROW EXECUTE FUNCTION on_x103();
"""


class P28(cardrun.Cards):
    def __init__(self, admin: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        super().__init__(admin, SQL, MUTATIONS, drop)

    # --- helpers ---------------------------------------------------------------------------------

    def code(self, sql: str, conn: pg.Conn | None = None) -> str | None:
        return self.send(sql, conn).get("sqlstate")

    def reset(self, batch: bool = True) -> None:
        pg.script(self.admin, SQL / "001_schema.sql")
        for name in ("schema", LOAD):
            assert "results" in self.card(name), self.ran[name]
        self.ok(
            "INSERT INTO riders SELECT 'r00' || n FROM generate_series(1, 6) AS n;"
            "INSERT INTO rides VALUES ('x001', 'r001', '2026-03-01', 12.00)"
        )
        if batch:
            self.stage("b1", B1)

    def stage(self, batch: str, rows: list[tuple[Any, ...]]) -> None:
        with self.admin.cursor() as cur:
            cur.executemany(
                "INSERT INTO ride_in VALUES (%s, %s, %s, %s, %s, %s)",
                [(batch, n, *row) for n, row in enumerate(rows, 1)],
            )

    def call(self, batch: str = "b1") -> str:
        return self.cards["call_load"].replace("'b1'", f"'{batch}'")

    def counts(self, out: dict[str, Any]) -> Any:
        return out["results"][-1][0] if "results" in out else out

    def load(self, batch: str = "b1", conn: pg.Conn | None = None) -> Any:
        if batch == "b1":
            return self.counts(self.card("call_load", conn))
        return self.counts(self.send(self.call(batch), conn))

    def rides(self) -> list[list[Any]]:
        return self.rows("SELECT ride_id, fare FROM rides ORDER BY ride_id")

    def rejects(self, batch: str = "b1") -> list[list[Any]]:
        return self.rows(
            f"SELECT row_num, code FROM rejects WHERE batch_id = '{batch}' ORDER BY row_num, code"
        )

    def state(self, counts: Any) -> dict[str, Any]:
        return {"counts": counts, "rides": self.rides(), "rejects": self.rejects()}

    def left(self, out: dict[str, Any]) -> dict[str, Any]:
        """A load that should have failed: its error, and what it left behind."""
        return {
            "sqlstate": out.get("sqlstate"),
            "message": out.get("message"),
            "returned": out.get("results"),
            "rides": self.rides(),
            "rejects": self.rejects(),
        }

    # --- the load --------------------------------------------------------------------------------

    def plain_insert(self) -> dict[str, Any]:
        self.reset()
        out: dict[str, Any] = {
            "two_rows": self.code(
                "INSERT INTO rides VALUES ('x100', 'r001', '2026-03-02', 8.50), "
                "('x101', 'r002', '2026-03-02', -3)"
            ),
            "after_two_rows": self.rides(),
        }
        out["whole_batch"] = self.code(
            "INSERT INTO rides SELECT ride_id, rider_id, ride_day::date, fare::numeric(8, 2) "
            "FROM ride_in WHERE batch_id = 'b1' ORDER BY row_num"
        )
        return out | {"after_whole_batch": self.rides()}

    def first_replay_fix(self) -> dict[str, Any]:
        self.reset()
        head, tail = self.split("call_load", "load_batch('b1');\n")
        with pg.session() as loader:
            self.ok(head, loader)
            seen = self.rides()
            self.ok(tail, loader)
        self.reset()
        out: dict[str, Any] = {"reader_while_open": seen, "first": self.state(self.load())}
        out["replay"] = self.state(self.load())
        self.ok("INSERT INTO riders VALUES ('r999')")
        out["rider_added"] = self.state(self.load())
        out["printed_rejects"] = [r[0] for r in self.card("rejects")["results"][0]]
        self.card("checks")
        self.card("duplicates")
        return out

    def reason_changes(self) -> dict[str, Any]:
        """Row 3 first lacks its rider; then another writer stores its ride id."""
        self.reset()
        self.load()
        reason = "SELECT code FROM rejects WHERE batch_id = 'b1' AND row_num = 3"
        before = self.one(reason)
        self.ok("INSERT INTO rides VALUES ('x102', 'r001', '2026-03-02', 7)")
        self.load()
        return {"before": before, "after": self.one(reason), "reject_rows": len(self.rejects())}

    def abort(self) -> dict[str, Any]:
        self.reset()
        head, _ = self.split("call_load", "load_batch('b1');\n")
        with pg.session() as loader:
            self.ok(head, loader)
            loader.execute("ROLLBACK")
        out = {"rides": self.rides(), "rejects": self.rejects()}
        return out | {"rerun": self.load()}

    def two_loaders(self) -> dict[str, Any]:
        self.reset()
        head, _ = self.split("call_load", "load_batch('b1');\n")
        waiting, second = self.duel(head, self.cards["call_load"])
        return {
            "waiting": waiting,
            "second": self.counts(second),
            "rides": self.rides(),
            "reject_rows": len(self.rejects()),
        }

    def opposite_order(self) -> dict[str, Any]:
        self.reset(batch=False)
        two = [("x200", "r001", "2026-03-02", "5"), ("x201", "r002", "2026-03-02", "6")]
        self.stage("p", two)
        self.stage("q", two[::-1])
        self.ok(PAUSE)
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(self.send, self.call("p"), a)
            self.ok("SELECT pg_sleep(0.5)")
            second = pool.submit(self.send, self.call("q"), b)
            out = {"a": first.result(timeout=40), "b": second.result(timeout=40)}
        return {k: v["results"][-1][0] if "results" in v else v["sqlstate"] for k, v in out.items()}

    def same_id(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for name, first in (("both_valid", "5"), ("first_invalid", "-1")):
            self.reset(batch=False)
            row = ("x300", "r001", "2026-03-02")
            self.stage("s", [(*row, first), (*row, "6")])
            counts = self.load("s")
            out[name] = {
                "counts": counts,
                "fare": self.one("SELECT fare FROM rides WHERE ride_id = 'x300'"),
                "rejects": self.rejects("s"),
            }
        return out

    def older_version(self) -> dict[str, Any]:
        self.reset(batch=False)
        self.ok("UPDATE rides SET fare = 13 WHERE ride_id = 'x001'")  # the newer value
        self.stage("old", [("x001", "r001", "2026-03-01", "12.00")])
        counts = self.load("old")
        return {
            "counts": counts,
            "fare": self.one("SELECT fare FROM rides WHERE ride_id = 'x001'"),
            "rejects": self.rejects("old"),
        }

    def other_errors(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for name, body in (
            ("injected_error", "RAISE EXCEPTION 'disk full (test)' USING ERRCODE = '53100'"),
            ("swallowed_insert", "RETURN NULL"),
        ):
            self.reset()
            self.ok(ON_X103.format(body=body))
            out[name] = self.left(self.send(self.cards["call_load"]))
        return out

    def threshold_and_empty(self) -> dict[str, Any]:
        self.reset()
        out: dict[str, Any] = {"threshold": self.left(self.card("call_load_limit"))}
        return out | {"empty_batch": self.load("nothing")}

    def deferred_fk(self) -> dict[str, Any]:
        self.reset()
        self.ok(
            "ALTER TABLE rides ALTER CONSTRAINT rides_rider_id_fkey DEFERRABLE INITIALLY DEFERRED"
        )
        head, tail = self.split("call_load", "load_batch('b1');\n")
        with pg.session() as loader:
            counts = self.ok(head, loader)[-1][0]
            commit = self.code(tail, loader)
        return {
            "counts": counts,
            "commit_sqlstate": commit,
            "rides": self.rides(),
            "rejects": self.rejects(),
        }

    # --- what the table lets through --------------------------------------------------------------

    def cross_row_check(self) -> dict[str, Any]:
        """A check that calls a function summing other rows; the limit is 100."""
        self.reset(batch=False)
        self.ok(
            "CREATE TABLE day_fare (ride_id text PRIMARY KEY, fare numeric(8, 2));"
            "CREATE FUNCTION under_limit(f numeric) RETURNS boolean LANGUAGE sql AS "
            "'SELECT coalesce(sum(fare), 0) + f <= 100 FROM day_fare';"
            "ALTER TABLE day_fare ADD CHECK (under_limit(fare))"
        )
        self.ok("INSERT INTO day_fare VALUES ('a', 60)")
        single = self.code("INSERT INTO day_fare VALUES ('b', 60)")
        self.ok("DELETE FROM day_fare")
        with pg.session() as a, pg.session() as b:
            a.execute("BEGIN")
            b.execute("BEGIN")
            codes = [
                self.code("INSERT INTO day_fare VALUES ('a', 60)", a),
                self.code("INSERT INTO day_fare VALUES ('b', 60)", b),
            ]
            a.execute("COMMIT")
            b.execute("COMMIT")
        return {
            "single_session": single,
            "two_sessions": codes,
            "total": self.one("SELECT sum(fare) FROM day_fare"),
        }

    def passes(self) -> dict[str, Any]:
        self.reset(batch=False)
        self.ok(
            "CREATE TABLE one_sided (fare numeric CHECK (fare >= 0));"
            "CREATE TABLE required (fare numeric NOT NULL CHECK (fare >= 0));"
            "CREATE TABLE two_sided (fare numeric CHECK (fare >= 0 AND fare <= 500));"
            "CREATE TABLE promo (code text UNIQUE);"
            "CREATE TABLE promo_one_null (code text UNIQUE NULLS NOT DISTINCT);"
            "CREATE TABLE tip (rider_id text REFERENCES riders);"
            "CREATE TABLE rounded (fare numeric(8, 2))"
        )
        self.ok("INSERT INTO rounded VALUES (3.999)")
        return {
            "null_under_check": self.code("INSERT INTO one_sided VALUES (NULL)"),
            "null_with_not_null": self.code("INSERT INTO required VALUES (NULL)"),
            "two_null_unique": self.code("INSERT INTO promo VALUES (NULL), (NULL)"),
            "nulls_not_distinct": self.code("INSERT INTO promo_one_null VALUES (NULL), (NULL)"),
            "null_foreign_key": self.code("INSERT INTO tip VALUES (NULL)"),
            "nan_one_sided": self.code("INSERT INTO one_sided VALUES ('NaN')"),
            "nan_two_sided": self.code("INSERT INTO two_sided VALUES ('NaN')"),
            "stored_3_999": self.one("SELECT fare FROM rounded"),
        }

    def race(self) -> dict[str, Any]:
        """Each session looks, finds nothing and inserts."""
        out: dict[str, Any] = {}
        look = "SELECT count(*) FROM seen WHERE ride_id = 'x9'"
        add = "INSERT INTO seen VALUES ('x9')"
        self.reset(batch=False)
        self.ok("CREATE TABLE seen (ride_id text)")
        with pg.session() as a, pg.session() as b:
            a.execute("BEGIN")
            b.execute("BEGIN")
            assert (self.one(look, a), self.one(look, b)) == (0, 0)
            self.ok(add, a)
            self.ok(add, b)
            a.execute("COMMIT")
            b.execute("COMMIT")
        out["no_key_rows"] = self.one("SELECT count(*) FROM seen")
        self.ok("TRUNCATE seen; ALTER TABLE seen ADD UNIQUE (ride_id)")
        waiting, second = self.duel(f"BEGIN; {add}", add)
        return out | {
            "with_key_waiting": waiting,
            "with_key_second": second.get("sqlstate"),
            "with_key_rows": self.one("SELECT count(*) FROM seen"),
        }

    # --- adding a rule later ----------------------------------------------------------------------

    def mode(self, statements: str) -> str:
        """The strongest lock on rides while the open transaction that ran `statements` holds."""
        strength = ["ShareUpdateExclusiveLock", "ShareRowExclusiveLock", "AccessExclusiveLock"]
        with pg.session() as job:
            self.ok(statements, job)
            held = [
                r[0]
                for r in self.rows(
                    "SELECT mode FROM pg_locks WHERE relation = 'rides'::regclass "
                    f"AND pid = {job.info.backend_pid} AND granted"
                )
            ]
            job.execute("ROLLBACK")
        found = [m for m in strength if m in held]
        return found[-1] if found else ",".join(held)

    def open_card(self, name: str) -> str:
        return self.split(name, ";\nCOMMIT")[0].removesuffix("COMMIT")

    def rollout(self) -> dict[str, Any]:
        self.reset(batch=False)
        self.ok("INSERT INTO rides VALUES ('x900', 'r001', '2026-03-01', 250)")  # over the new cap
        cap = "ALTER TABLE rides ADD CONSTRAINT plain_cap CHECK (fare <= 100)"
        out: dict[str, Any] = {"plain_add": self.code(cap)}
        locks = {"plain_add_check": self.mode(f"BEGIN; {cap.replace('100', '1000')}")}
        locks["not_valid_check"] = self.mode(self.open_card("add_rule_not_valid"))
        assert "results" in self.card("add_rule_not_valid")
        out["new_bad_insert"] = self.code(
            "INSERT INTO rides VALUES ('x901', 'r001', '2026-03-01', 250)"
        )
        out["unrelated_update_of_old_row"] = self.code(
            "UPDATE rides SET rider_id = 'r002' WHERE ride_id = 'x900'"
        )
        out["validate_before_fix"] = self.code(self.cards["validate"])
        self.ok("UPDATE rides SET fare = 100 WHERE ride_id = 'x900'")
        locks["validate"] = self.mode(self.open_card("validate"))
        out["validate_after_fix"] = self.card("validate").get("sqlstate")
        out["unique_not_valid"] = self.code(
            "ALTER TABLE rides ADD CONSTRAINT u UNIQUE (rider_id, ride_day) NOT VALID"
        )
        locks["add_foreign_key"] = self.mode(
            "BEGIN; ALTER TABLE rides ADD CONSTRAINT again FOREIGN KEY (rider_id) REFERENCES riders"
        )
        notices: list[str] = []

        def note(d: Any) -> None:
            notices.append(d.message_primary or "")

        self.admin.add_notice_handler(note)
        self.ok("SET client_min_messages = debug1")
        assert "results" in self.card("not_null_in_steps"), self.ran["not_null_in_steps"]
        self.ok("RESET client_min_messages")
        self.admin.remove_notice_handler(note)
        out["not_null_notices"] = [n for n in notices if "zone" in n]
        out["set_not_null_skipped_scan"] = any(
            "sufficient to prove that it does not contain nulls" in n for n in notices
        )
        out["not_null_column"] = self.one(
            "SELECT is_nullable FROM information_schema.columns "
            "WHERE table_name = 'rides' AND column_name = 'zone'"
        )
        self.ok("ALTER TABLE rides ALTER COLUMN zone DROP NOT NULL")
        locks["set_not_null"] = self.mode("BEGIN; ALTER TABLE rides ALTER COLUMN zone SET NOT NULL")
        return out | {"locks": locks}

    def lock_queue(self) -> dict[str, Any]:
        """A reader's open transaction holds the table: the printed add waits, a later reader
        queues behind that wait, and the card's lock_timeout ends both waits."""
        self.reset(batch=False)
        read = "SELECT count(*) FROM rides"
        with (
            pg.session() as holder,
            pg.session() as alter,
            pg.session() as later,
            ThreadPoolExecutor(max_workers=2) as pool,
        ):
            self.ok(f"BEGIN; {read}", holder)
            adding = pool.submit(self.send, self.cards["add_rule_not_valid"], alter)
            out: dict[str, Any] = {"add_waits_for": self.blocked(alter, adding)}
            reading = pool.submit(self.send, read, later)
            out["later_reader_waits_for"] = self.blocked(later, reading)
            out["add"] = adding.result(timeout=30).get("sqlstate")
            out["later_reader"] = reading.result(timeout=30)["results"][0][0][0]
            out["holder_still_open"] = self.one(
                f"SELECT state FROM pg_stat_activity WHERE pid = {holder.info.backend_pid}"
            )
            holder.execute("ROLLBACK")
        return out

    def practice(self) -> dict[str, Any]:
        """The table and rows of the practice questions."""
        self.reset(batch=False)
        table = (
            "CREATE TABLE p (ride_id text PRIMARY KEY, fare numeric(8, 2) CHECK (fare >= 0), "
            "promo text UNIQUE)"
        )
        self.ok(table)
        rows = ("'a', NULL, 'k1'", "'b', 'NaN', 'k2'", "'c', 2.004, 'k3'")
        rows += ("'d', 1, NULL", "'e', 1, NULL")
        out: dict[str, Any] = {"alone": [self.code(f"INSERT INTO p VALUES ({r})") for r in rows]}
        out["stored"] = self.rows("SELECT ride_id, fare::text FROM p ORDER BY ride_id")
        bulk = (
            "INSERT INTO p SELECT 'n' || n, CASE n WHEN 5000 THEN -1 ELSE 1 END "
            "FROM generate_series(1, 10000) AS n"
        )
        out["bulk"] = [self.code(bulk), self.code(bulk)]
        out["bulk"].append(self.one("SELECT count(*) FROM p WHERE ride_id LIKE 'n%'"))
        self.ok("UPDATE p SET fare = 12 WHERE ride_id = 'd'")
        self.ok(
            "INSERT INTO p (ride_id, fare) VALUES ('d', 10) "
            "ON CONFLICT (ride_id) DO UPDATE SET fare = excluded.fare"
        )
        out["upsert_older_fare"] = self.one("SELECT fare FROM p WHERE ride_id = 'd'")
        self.ok("INSERT INTO p VALUES ('old', 900, 'k9')")
        self.ok("ALTER TABLE p ADD CONSTRAINT cap CHECK (fare <= 500) NOT VALID")
        out["not_valid"] = [
            self.code("INSERT INTO p VALUES ('new', 900, 'k10')"),
            self.code("UPDATE p SET promo = 'k11' WHERE ride_id = 'old'"),
            self.code("ALTER TABLE p VALIDATE CONSTRAINT cap"),
        ]
        return out

    def capture(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "plain_insert": self.plain_insert(),
            "load": self.first_replay_fix(),
            "reason_changes": self.reason_changes(),
            "abort": self.abort(),
            "two_loaders": self.two_loaders(),
            "opposite_order": self.opposite_order(),
            "same_id": self.same_id(),
            "older_version": self.older_version(),
            **self.other_errors(),
            **self.threshold_and_empty(),
            "deferred_fk": self.deferred_fk(),
            "cross_row_check": self.cross_row_check(),
            "passes": self.passes(),
            "race": self.race(),
            "rollout": self.rollout(),
            "lock_queue": self.lock_queue(),
            "practice": self.practice(),
            "delta": delta(self.drop == "delta_without_constraint"),
            "iceberg": iceberg(self.drop == "iceberg_optional_field"),
        }
        return out | {"ran": {k: self.ran[k] for k in sorted(self.ran)}}


# --- other stores ---------------------------------------------------------------------------------


def arrow(ids: list[str], fares: list[float | None]) -> Any:
    return pa.table({"ride_id": pa.array(ids, pa.string()), "fare": pa.array(fares, pa.float64())})


def delta(without_constraint: bool) -> dict[str, Any]:
    out: dict[str, Any] = {"engine": version("deltalake")}
    with tempfile.TemporaryDirectory() as directory:
        bad, good = f"{directory}/bad", f"{directory}/good"
        write_deltalake(bad, arrow(["a", "b"], [1.0, -1.0]))
        try:
            DeltaTable(bad).alter.add_constraint({"fare_ok": "fare >= 0"})
            out["add_over_bad_row"] = None
        except Exception as exc:
            out["add_over_bad_row"] = type(exc).__name__
        write_deltalake(good, arrow(["a", "b"], [1.0, 2.0]))
        out["add_on_clean_rows"] = None
        if not without_constraint:
            DeltaTable(good).alter.add_constraint({"fare_ok": "fare >= 0"})

        def append(ids: list[str], fares: list[float | None]) -> dict[str, Any]:
            before = DeltaTable(good).version()
            result: dict[str, Any] = {"error": False}
            try:
                write_deltalake(good, arrow(ids, fares), mode="append")
            except Exception as exc:
                result = {"error": True, "type": type(exc).__name__}
            table = DeltaTable(good)
            moved = {
                "version_moved": table.version() - before,
                "rows": cast(Any, table).to_pyarrow_table().num_rows,
            }
            return {"error": result["error"]} | moved

        out["mixed_batch"] = append(["c", "d"], [3.0, -3.0])
        out["null_fare"] = append(["e"], [None])
        out["clean_batch"] = append(["f", "g"], [3.0, 4.0])
        out["duplicate_id"] = append(["a"], [1.0])
    return out


def iceberg(optional: bool) -> dict[str, Any]:
    schema = Schema(
        NestedField(1, "ride_id", StringType(), required=not optional),
        identifier_field_ids=[] if optional else [1],
    )

    def one(value: str | None, nullable: bool) -> Any:
        field = pa.field("ride_id", pa.string(), nullable=nullable)
        return pa.table({"ride_id": [value]}, schema=pa.schema([field]))

    out: dict[str, Any] = {"engine": version("pyiceberg")}
    with tempfile.TemporaryDirectory() as directory, open_catalog(Path(directory)) as catalog:
        catalog.create_namespace_if_not_exists("p28")
        table: Any = cast(Any, catalog).create_table("p28.rides", schema)
        table.append(one("x1", optional))
        table.append(one("x1", optional))
        out["same_id_twice"] = table.scan().to_arrow().num_rows
        try:
            table.append(one(None, True))
            refused = False
        except ValueError as exc:
            refused = True
            out["message"] = str(exc).splitlines()[0]
        out["nullable_into_required"] = {
            "refused": refused,
            "rows": table.scan().to_arrow().num_rows,
        }
    return out


def capture(conn: pg.Conn, drop: str = "") -> dict[str, Any]:
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))}
    return {"sql": sql} | P28(conn, drop).capture()
