"""P27 materialized datasets on PostgreSQL 16: the cases of content/claims/p27.md. The printable SQL
is sql/patterns/p27/cards.sql and is sent as the file holds it. `drop` removes one guard."""

from concurrent.futures import ThreadPoolExecutor
from typing import Any

from sdde import cardrun
from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p27"
D1, D3 = "2026-03-01", "2026-03-03"
LATER = "greatest(as_of, now())"
LOCK = "SELECT pg_advisory_xact_lock(270028);\n"
DELETE_DAYS = "DELETE FROM day_revenue WHERE ride_day IN (SELECT ride_day FROM claimed);\n"

# guard -> [(card, text to replace, replacement)]
MUTATIONS = {
    "finish_time_as_of": [("refresh_job", LATER, "greatest(as_of, clock_timestamp())")],
    "as_of_not_greatest": [("refresh_job", LATER, "now()")],
    "no_refresh_lock": [("refresh_job", "SELECT pg_advisory_xact_lock(270027);\n", "")],
    "quiet_run_keeps_as_of": [
        (
            "incremental_job",
            "WHERE summary = 'day_revenue';",
            "WHERE summary = 'day_revenue' AND EXISTS (SELECT FROM claimed);",
        )
    ],
    "upsert_without_delete": [
        ("incremental_job", DELETE_DAYS, ""),
        (
            "incremental_job",
            "GROUP BY ride_day;",
            "GROUP BY ride_day\nON CONFLICT (ride_day) DO UPDATE "
            "SET rides = excluded.rides, revenue = excluded.revenue;",
        ),
    ],
    "update_marks_new_day_only": [
        ("marks", "IF TG_OP <> 'INSERT' THEN", "IF TG_OP = 'DELETE' THEN")
    ],
    "no_job_lock": [("incremental_job", LOCK, "")],
    "no_truncate_trigger": [
        (
            "marks",
            "CREATE TRIGGER ride_mark_truncate AFTER TRUNCATE ON rides\n"
            "    FOR EACH STATEMENT EXECUTE FUNCTION mark_all_days();",
            "",
        )
    ],
    "one_sided_compare": [("compare", "FULL JOIN", "LEFT JOIN")],
    "compare_ignores_marks": [
        (
            "compare",
            "\n    AND NOT EXISTS (\n"
            "        SELECT FROM ride_mark AS m WHERE m.ride_day = "
            "coalesce(b.ride_day, s.ride_day)\n"
            "    )",
            "",
        )
    ],
}
# The two shortcuts of claim 11 replace the card they shortcut.
SHORTCUTS = ("unique_marks", "compute_first")
GUARDS = (*MUTATIONS, *SHORTCUTS)


class P27(cardrun.Cards):
    def __init__(self, admin: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        super().__init__(admin, SQL, MUTATIONS, drop)
        if drop == "compute_first":
            self.cards["incremental_job"] = self.cards["shortcut_compute_first"]

    # --- helpers ---------------------------------------------------------------------------------

    def reset(self) -> None:
        pg.script(self.admin, SQL / "001_schema.sql")
        for name in ("views", "marks"):
            assert "results" in self.card(name), self.ran[name]

    def add(self, ride_id: str, conn: pg.Conn | None = None, day: str = D3) -> None:
        self.ok(f"INSERT INTO rides VALUES ('{ride_id}', '{day}', 10)", conn)

    def day(self, table: str, day: str = D3) -> Any:
        rows = self.rows(f"SELECT rides, revenue FROM {table} WHERE ride_day = '{day}'")
        return rows[0] if rows else None

    def summary(self) -> list[list[Any]]:
        return self.rows("SELECT * FROM day_revenue ORDER BY ride_day")

    def marks(self) -> list[str]:
        return [r[0] for r in self.rows("SELECT ride_day FROM ride_mark ORDER BY ride_day")]

    def as_of(self, name: str = "day_revenue") -> Any:
        return self.one(f"SELECT as_of FROM refresh_log WHERE summary = '{name}'")

    def job(self, name: str = "incremental_job") -> None:
        out = self.card(name)
        assert "results" in out, (name, out)

    def run_job(self) -> None:
        """The incremental job as the current run has it, without recording it as printed."""
        self.ok(self.cards["incremental_job"])

    def pause_after_claim(self) -> tuple[str, str]:
        claim = "FROM taken;\n"
        if claim not in self.cards["incremental_job"]:
            claim = "GROUP BY ride_day;\n"  # the compute-first shortcut: after its read
        return self.split("incremental_job", claim)

    # --- cases -----------------------------------------------------------------------------------

    def stale(self) -> dict[str, Any]:
        self.reset()
        self.add("x300")
        out = {"view": self.day("day_revenue_live"), "matview": self.day("day_revenue_mv")}
        self.ok("REFRESH MATERIALIZED VIEW day_revenue_mv")
        return out | {"matview_refreshed": self.day("day_revenue_mv")}

    def readers(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        read = f"SELECT rides, revenue FROM day_revenue_mv WHERE ride_day = '{D3}'"
        for name, word in (("plain", ""), ("concurrently", "CONCURRENTLY ")):
            self.reset()
            self.add("x300")
            waiting, got = self.duel(f"BEGIN; REFRESH MATERIALIZED VIEW {word}day_revenue_mv", read)
            out[name] = {"waiting": waiting, "read": got["results"][0][0]}
        refresh = "REFRESH MATERIALIZED VIEW CONCURRENTLY day_revenue_mv"
        out["second_refresh"], _ = self.duel(f"BEGIN; {refresh}", refresh)
        return out

    def requirements(self) -> dict[str, Any]:
        self.reset()
        refresh = "REFRESH MATERIALIZED VIEW CONCURRENTLY day_revenue_mv"
        self.ok("DROP INDEX day_revenue_mv_day")
        out: dict[str, Any] = {"no_unique_index": self.send(refresh).get("sqlstate")}
        self.ok("CREATE UNIQUE INDEX part ON day_revenue_mv (ride_day) WHERE rides > 0")
        out["partial_unique_index"] = self.send(refresh).get("sqlstate")
        self.ok(
            "CREATE MATERIALIZED VIEW empty_mv AS SELECT * FROM day_revenue_live WITH NO DATA;"
            "CREATE UNIQUE INDEX ON empty_mv (ride_day)"
        )
        out["read_with_no_data"] = self.send("SELECT * FROM empty_mv").get("sqlstate")
        concurrent = "REFRESH MATERIALIZED VIEW CONCURRENTLY empty_mv"
        out["concurrently_with_no_data"] = self.send(concurrent).get("sqlstate")
        self.ok("REFRESH MATERIALIZED VIEW empty_mv")
        self.ok(concurrent)
        out["after_plain_then_concurrently"] = self.day("empty_mv")
        return out

    def mid_refresh(self) -> dict[str, Any]:
        """A ride commits after REFRESH returned and before the job commits."""
        self.reset()
        before = self.as_of("day_revenue_mv")
        head, tail = self.split("refresh_job", "CONCURRENTLY day_revenue_mv;\n")
        with pg.session() as job, pg.session() as reader:
            self.ok(head, job)
            self.add("x300")
            committed_by = self.one("SELECT clock_timestamp()")
            self.ok(tail, job)
            as_of = self.as_of("day_revenue_mv")
            out: dict[str, Any] = {
                "first": self.day("day_revenue_mv"),
                "as_of_before_that_commit": as_of < committed_by,
            }
        self.reset()
        before = self.as_of("day_revenue_mv")
        head, tail = self.split("refresh_job", "WHERE summary = 'day_revenue_mv';\n")
        with pg.session() as job, pg.session() as reader:
            self.add("x300")
            self.ok(head, job)
            seen = self.rows(
                f"SELECT rides, revenue FROM day_revenue_mv WHERE ride_day = '{D3}'", reader
            )[0]
            now = self.one("SELECT as_of FROM refresh_log WHERE summary = 'day_revenue_mv'", reader)
            self.ok(tail, job)
        out["reader_while_open"] = {"matview": seen, "as_of_unchanged": now == before}
        self.reset()
        head, tail = self.split("refresh_job", "CONCURRENTLY day_revenue_mv;\n")
        with pg.session() as job:
            self.ok(head, job)
            self.add("x300")
            self.ok(tail, job)
        self.job("refresh_job")
        return out | {"next": self.day("day_revenue_mv")}

    def two_refresh_jobs(self) -> dict[str, Any]:
        """Job 1 holds its transaction before REFRESH, so a wait can only be on its own lock."""
        self.reset()
        head, tail = self.cards["refresh_job"].split("REFRESH", 1)
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            self.ok(head, a)
            done = pool.submit(self.send, self.cards["refresh_job"], b)
            waiting = self.blocked(b, done)
            self.add("x300")
            self.ok("REFRESH" + tail, a)
            assert "results" in done.result(timeout=30), done.result()
        return {"waiting": waiting, "second_result": self.day("day_revenue_mv")}

    def as_of_order(self) -> tuple[dict[str, Any], dict[str, Any], list[Any]]:
        self.reset()
        with pg.session() as older:
            self.ok("BEGIN ISOLATION LEVEL READ COMMITTED; SELECT 1", older)
            self.job("refresh_job")
            newer = self.as_of("day_revenue_mv")
            rest = self.cards["refresh_job"].split("\n", 1)[1]  # all but its BEGIN
            self.ok(rest, older)
        kept = {"as_of_kept": self.as_of("day_revenue_mv") == newer}
        self.reset()
        self.add("x300")
        before = self.as_of("day_revenue_mv")
        head, _ = self.split("refresh_job", "WHERE summary = 'day_revenue_mv';\n")
        with pg.session() as job:
            self.ok(head, job)
            job.execute("ROLLBACK")
        rolled = {
            "matview": self.day("day_revenue_mv"),
            "as_of_unchanged": self.as_of("day_revenue_mv") == before,
        }
        self.ok("DELETE FROM rides")
        self.job("refresh_job")
        return kept, rolled, self.rows("SELECT * FROM day_revenue_mv")

    def after_change(self, change: str) -> dict[str, Any]:
        self.reset()
        self.ok(change)
        marks = self.marks()
        self.job()
        return {"marks": marks, "summary": self.summary()}

    def changes(self) -> dict[str, Any]:
        return {
            "insert": self.after_change(f"INSERT INTO rides VALUES ('x300', '{D3}', 10)"),
            "fare_update": self.after_change("UPDATE rides SET fare = 25 WHERE ride_id = 'x000'"),
            "day_move": self.after_change(
                f"UPDATE rides SET ride_day = '{D1}' WHERE ride_id = 'x100'"
            ),
            "delete_day": self.after_change(f"DELETE FROM rides WHERE ride_day = '{D3}'"),
        }

    def quiet(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for name, setup in (("seeded", ""), ("empty", "TRUNCATE rides, day_revenue, ride_mark")):
            self.reset()
            if setup:
                self.ok(setup + "; DELETE FROM ride_mark")
            before = self.as_of()
            self.job()
            out[name] = {"summary": self.summary(), "as_of_advanced": self.as_of() > before}
        return out

    def abort(self) -> dict[str, Any]:
        self.reset()
        self.add("x300")
        before = self.as_of()
        head, _ = self.pause_after_claim()
        with pg.session() as job:
            self.ok(head, job)
            job.execute("ROLLBACK")
        return {
            "marks": len(self.marks()),
            "d3": self.day("day_revenue"),
            "as_of_unchanged": self.as_of() == before,
        }

    def writer_open(self, job: str = "incremental_job") -> dict[str, Any]:
        """A ride is inserted and not committed while the job (or the rebuild) runs."""
        self.reset()
        with pg.session() as writer, pg.session() as runner, ThreadPoolExecutor(1) as pool:
            writer.execute("BEGIN")
            self.add("x300", writer)
            done = pool.submit(self.send, self.cards[job], runner)
            waiting = self.blocked(runner, done)
            writer.execute("COMMIT")
            assert "results" in done.result(timeout=30), done.result()
        out = {"job_waiting" if job == "incremental_job" else "waiting": waiting}
        out |= {"first": self.day("day_revenue"), "marks_left": len(self.marks())}
        self.run_job()
        return out | {"next": self.day("day_revenue")}

    def writer_between(self) -> dict[str, Any]:
        """A ride commits after the job claimed the marks and before it reads rides."""
        self.reset()
        self.ok(
            "UPDATE rides SET fare = fare WHERE ride_id = 'x200'"
        )  # a mark to claim, same totals
        head, tail = self.pause_after_claim()
        with pg.session() as job:
            self.ok(head, job)
            self.add("x300")
            self.ok(tail, job)
        out = {"first": self.day("day_revenue"), "marks_left": len(self.marks())}
        self.run_job()
        return out | {"next": self.day("day_revenue"), "marks_end": len(self.marks())}

    def held_job(self, second: str) -> tuple[str, dict[str, Any]]:
        """Job A holds its transaction after replacing the days; B sends `second`."""
        head, tail = self.cards["incremental_job"].split("UPDATE refresh_log")
        return self.duel(head, second, "UPDATE refresh_log" + tail)

    def two_jobs(self) -> dict[str, Any]:
        self.reset()
        self.add("x300")
        head, tail = self.cards["incremental_job"].split("UPDATE refresh_log")
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            self.ok(head, a)
            self.add("x301")
            done = pool.submit(self.send, self.cards["incremental_job"], b)
            waiting = self.blocked(b, done)
            self.ok("UPDATE refresh_log" + tail, a)
            second = done.result(timeout=30)
        return {
            "waiting": waiting,
            "second_error": second.get("sqlstate"),
            "d3": self.day("day_revenue"),
        }

    def job_during_rebuild(self) -> dict[str, Any]:
        self.reset()
        head, tail = self.split("rebuild", "FROM rides GROUP BY ride_day;\n")
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            self.ok(head, a)
            self.add("x300")
            done = pool.submit(self.send, self.cards["incremental_job"], b)
            waiting = self.blocked(b, done)
            self.ok(tail, a)
            second = done.result(timeout=30)
        return {
            "waiting": waiting,
            "second_error": second.get("sqlstate"),
            "d3": self.day("day_revenue"),
        }

    def lost(self) -> dict[str, Any]:
        base = "day_revenue_live"
        return {
            "summary": self.day("day_revenue"),
            "base": self.day(base),
            "marks": len(self.marks()),
        }

    def interleave_two_writers(self) -> None:
        """A commits a ride; B inserts one and stays open; the job runs; B commits."""
        self.add("x300")
        with pg.session() as b:
            b.execute("BEGIN")
            self.add("x301", b)
            self.run_job()
            b.execute("COMMIT")

    def shortcuts(self) -> dict[str, Any]:
        self.reset()
        if self.drop == "unique_marks":  # one mark per change is the guard under test here
            self.ok(self.cards["shortcut_unique_marks"])
        self.interleave_two_writers()
        marks = len(self.marks())
        self.run_job()
        out: dict[str, Any] = {
            "one_mark_per_change": {"marks": marks, "next": self.day("day_revenue")}
        }
        self.reset()
        assert "results" in self.card("shortcut_unique_marks")
        self.interleave_two_writers()
        self.run_job()
        out["shortcut_unique_marks"] = self.lost()
        self.reset()
        head, tail = self.cards["shortcut_compute_first"].split("DELETE FROM ride_mark;\n")
        with pg.session() as job:
            self.ok(head, job)
            self.add("x300")
            self.ok("DELETE FROM ride_mark;\n" + tail, job)
        out["shortcut_compute_first"] = self.lost()
        self.reset()
        self.job("shortcut_compute_first")  # also in one send, as printed
        return out

    def truncate(self) -> dict[str, Any]:
        self.reset()
        self.ok("TRUNCATE rides")
        marks = self.marks()
        self.run_job()
        out: dict[str, Any] = {"with_trigger": {"marks": marks, "summary": self.summary()}}
        self.reset()
        self.ok("DROP TRIGGER IF EXISTS ride_mark_truncate ON rides; TRUNCATE rides")
        marks = self.marks()
        self.run_job()
        out["without_trigger"] = {
            "marks": marks,
            "summary": self.summary(),
            "compare": self.card("compare")["results"][0],
        }
        self.reset()
        self.add("x300")
        waiting, done = self.held_job("TRUNCATE rides")
        assert "results" in done, done
        marks = self.marks()
        self.run_job()
        out["during_job"] = {"waiting": waiting, "marks": marks, "summary": self.summary()}
        return out

    def compare(self) -> dict[str, Any]:
        def found() -> list[Any]:
            return self.card("compare")["results"][0]

        self.reset()
        self.add("x300")
        out: dict[str, Any] = {"pending_change": found()}
        self.reset()
        self.ok("ALTER TABLE rides DISABLE TRIGGER ride_mark_row")
        self.add("x300")
        out["unmarked_insert"] = found()
        self.reset()
        self.ok("ALTER TABLE rides DISABLE TRIGGER ride_mark_row")
        self.ok(f"DELETE FROM rides WHERE ride_day = '{D1}'")
        out["unmarked_day_delete"] = found()
        self.job("rebuild")
        return out | {"after_rebuild": found()}

    def checks(self) -> list[Any]:
        self.reset()
        self.add("x300")
        ages, pending = self.card("checks")["results"]
        return [[r[0] for r in ages], pending[0][0]]

    def capture(self) -> dict[str, Any]:
        self.reset()
        seed = self.rows("SELECT count(*), sum(fare) FROM rides")[0]
        out: dict[str, Any] = {
            "seed": {"rides": seed[0], "revenue": seed[1], "summary": self.summary()},
            "stale": self.stale(),
            "readers": self.readers(),
            "requirements": self.requirements(),
            "mid_refresh": self.mid_refresh(),
            "two_refresh_jobs": self.two_refresh_jobs(),
        }
        kept, rolled, empty = self.as_of_order()
        out |= {
            "older_job_commits_last": kept,
            "refresh_rollback": rolled,
            "refresh_empty_base": empty,
            "marks": self.changes(),
            "quiet": self.quiet(),
            "abort": self.abort(),
            "writer_open": self.writer_open(),
            "writer_between": self.writer_between(),
            "two_incremental_jobs": self.two_jobs(),
            "job_during_rebuild": self.job_during_rebuild(),
            **self.shortcuts(),
            "truncate": self.truncate(),
            "compare": self.compare(),
            "rebuild_writer_open": self.writer_open("rebuild"),
            "checks": self.checks(),
        }
        return out | {"ran": {k: self.ran[k] for k in sorted(self.ran)}}


def capture(conn: pg.Conn, drop: str = "") -> dict[str, Any]:
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))}
    return {"sql": sql} | P27(conn, drop).capture()
