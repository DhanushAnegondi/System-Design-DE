"""P31 skew and late data detection on PostgreSQL 16: the cases of content/claims/p31.md.
The printable SQL is sql/patterns/p31/cards.sql. `drop` removes one guard."""

from collections.abc import Generator
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import contextmanager
from datetime import date
from typing import Any

from sdde import cardrun
from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p31"
CLOSE, RESTATE, DROP = "close_function", "restate_function", "drop_function"
PAST = ((date(2026, 10, 27), 40), (date(2026, 11, 3), 38), (date(2026, 11, 10), 42),
        (date(2026, 11, 17), 40))  # fmt: skip
MONDAY, TUESDAY = date(2026, 11, 23), date(2026, 11, 24)

CLOSE_LOCK = (
    CLOSE,
    "PERFORM pg_advisory_xact_lock(2, p_day - DATE '2000-01-01'); -- close",
    "-- close",
)
# guard -> [(card, text to replace, replacement)]
MUTATIONS: dict[str, list[tuple[str, str, str]]] = {
    "no_empty_rule": [(CLOSE, "passes := n > 0 AND (", "passes := (")],
    "group_events_only": [
        (
            "station_shape",
            "FROM stations s\n    LEFT JOIN events e",
            "FROM stations s\n    JOIN events e",
        )
    ],
    "no_null_flag": [
        ("station_shape", "nullif(median, 0) IS NULL AS no_ratio", "false AS no_ratio")
    ],
    "no_close_lock": [CLOSE_LOCK],
    "no_restate_lock": [
        (
            RESTATE,
            "PERFORM pg_advisory_xact_lock(2, p_day - DATE '2000-01-01'); -- restate",
            "-- restate",
        )
    ],
    "recount": [
        (
            RESTATE,
            "event_count = event_count + added,",
            "event_count = event_count + (SELECT count(*) FROM day_events WHERE day = p_day),",
        )
    ],
    "no_drop_lock": [
        (DROP, "PERFORM pg_advisory_xact_lock(2, p_day - DATE '2000-01-01'); -- drop", "-- drop")
    ],
}
GUARDS = tuple(MUTATIONS)

# A test trigger: the session named 'pause' stops here until the harness lets go.
PAUSE = """
CREATE OR REPLACE FUNCTION pause() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('application_name') = 'pause' THEN
        PERFORM pg_advisory_xact_lock(99, 0);
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER pause BEFORE {at} FOR EACH ROW EXECUTE FUNCTION pause();
"""


class P31(cardrun.Cards):
    def __init__(self, admin: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        super().__init__(admin, SQL, MUTATIONS, drop)

    # --- helpers ---------------------------------------------------------------------------------

    def reset(self, past: int = 4) -> list[str]:
        """An empty schema with the last `past` Tuesdays loaded and closed in date order."""
        pg.script(self.admin, SQL / "001_schema.sql")
        for name in ("schema", CLOSE, RESTATE, DROP):
            assert "results" in self.card(name), self.ran[name]
        self.ok("INSERT INTO stations SELECT 'S' || n FROM generate_series(1, 5) AS n")
        out: list[str] = []
        for d, n in PAST[len(PAST) - past :]:
            self.add(d, n)
            out.append(self.close(d))
        return out

    def add(
        self,
        d: date,
        n: int,
        station: str = "",
        tag: str = "e",
        conn: pg.Conn | None = None,
        at: str = "10:00+00",
    ) -> int:
        """n events of day d; returns how many rows were new (a resend keeps its ids)."""
        who = f"'{station}'" if station else "'S' || (1 + (i - 1) % 5)"
        sql = (
            "WITH new AS (INSERT INTO events (event_id, station_id, event_time) "
            f"SELECT '{d}-{tag}-' || lpad(i::text, 3, '0'), {who}, '{d} {at}' "
            f"FROM generate_series(1, {n}) AS i ON CONFLICT (event_id) DO NOTHING RETURNING 1) "
            "SELECT count(*) FROM new"
        )
        return self.ok(sql, conn)[0][0][0]

    def stations_of(self, d: date, counts: tuple[int, ...]) -> None:
        for i, n in enumerate(counts, 1):
            if n:
                self.add(d, n, f"S{i}", tag=f"S{i}")

    def value(self, sql: str, conn: pg.Conn | None = None) -> Any:
        out = self.send(sql, conn)
        return out["results"][0][0][0] if "results" in out else out["sqlstate"]

    def close(self, d: date = TUESDAY, conn: pg.Conn | None = None) -> str:
        if d == TUESDAY:
            out = self.card("call_close", conn)
            return out["results"][0][0][0] if "results" in out else out["sqlstate"]
        return self.value(f"SELECT close_day('{d}')", conn)

    def restate(self, d: date = MONDAY, conn: pg.Conn | None = None) -> Any:
        return self.value(f"SELECT restate_day('{d}')", conn)

    def drop_event(self, event: str, d: date = TUESDAY, conn: pg.Conn | None = None) -> str:
        return self.value(f"SELECT drop_event('{d}', '{event}')", conn)

    def day_row(self, d: date) -> list[Any] | None:
        found = self.rows(f"SELECT event_count, revision FROM days WHERE day = '{d}'")
        return found[0] if found else None

    def stored_day_row(self, d: date) -> list[Any]:
        """The days row of a day the case has already closed."""
        row = self.day_row(d)
        assert row is not None, f"no days row for {d}"
        return row

    def published(self, d: date) -> list[str]:
        sql = f"SELECT event_id FROM day_events WHERE day = '{d}' ORDER BY 1"
        return [r[0] for r in self.rows(sql)]

    def ids(self, d: date) -> list[str]:
        sql = f"SELECT event_id FROM events WHERE event_time::date = '{d}' ORDER BY 1"
        return [r[0] for r in self.rows(sql)]

    def holds(self) -> int:
        return self.one("SELECT count(*) FROM holds")

    def card_rows(self, name: str) -> list[Any]:
        return self.card(name)["results"][0]

    def shape(self) -> list[list[Any]]:
        return self.card_rows("station_shape")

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

    def paused(self, conn: pg.Conn, done: Future[Any]) -> None:
        assert self.waits_on(conn, done) == "advisory:99"

    # --- shape -----------------------------------------------------------------------------------

    def fixture(self) -> dict[str, Any]:
        """The sheet's 214 rows: four Tuesdays, Monday with 30 then 4 late, Tuesday with 20."""
        closes = self.reset()
        self.add(MONDAY, 30)
        closes.append(self.close(MONDAY))
        self.add(MONDAY, 4, "S4", tag="late")
        self.stations_of(TUESDAY, (12, 3, 3, 2, 0))
        return {"closes": closes, "events": self.one("SELECT count(*) FROM events")}

    def tuesday(self) -> dict[str, Any]:
        self.fixture()
        result = self.close()
        hold = self.rows(f"SELECT event_count, usual FROM holds WHERE day = '{TUESDAY}'")
        return {
            "result": result,
            "hold": hold[0] if hold else None,
            "days_row": self.day_row(TUESDAY),
        }

    def stations(self) -> list[list[Any]]:
        self.fixture()
        return self.shape()

    def stations_zero_median(self) -> list[list[Any]]:
        self.reset(0)
        self.stations_of(TUESDAY, (90, 10, 0, 0, 0))
        return self.shape()

    def stations_all_zero(self) -> list[list[Any]]:
        self.reset(0)
        return self.shape()

    def ratio_edge(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for n in (9, 10):
            self.reset(0)
            self.stations_of(TUESDAY, (n, 3, 3, 3, 0))
            first = self.shape()[0]
            out[str(n)] = [first[2], first[6]]
        return out

    def quiet_edge(self) -> dict[str, Any]:
        """Median 30: nine events is 0.3 times, below a third; ten is exactly a third."""
        out: dict[str, Any] = {}
        for n in (9, 10):
            self.reset(0)
            self.stations_of(TUESDAY, (n, 30, 30, 30, 0))
            first = self.shape()[0]
            out[str(n)] = [first[2], first[7]]
        return out

    def too_early(self) -> dict[str, Any]:
        """A close called before the day has ended writes nothing."""
        self.reset(0)
        today = self.one("SELECT current_date")
        self.add(today, 5)
        return {
            "result": self.value("SELECT close_day(current_date)"),
            "days": self.one("SELECT count(*) FROM days"),
            "holds": self.holds(),
        }

    # --- the close -------------------------------------------------------------------------------

    def empty_day(self) -> dict[str, Any]:
        self.reset(0)
        out: dict[str, Any] = {"no_history": self.close()}
        self.reset()
        self.ok(f"INSERT INTO accepts VALUES ('{TUESDAY}', 0, 60, 'on-call', 'test')")
        out["accept_0_to_60"] = self.close()
        return out | {"days": self.one(f"SELECT count(*) FROM days WHERE day = '{TUESDAY}'")}

    def history_depth(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for past in (1, 2, 3):
            self.reset(past)
            self.add(TUESDAY, 5)
            out[str(past)] = self.close()
        return out

    def volume(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for n in (27, 28, 60, 61):
            self.reset()
            self.add(TUESDAY, n)
            out[str(n)] = self.close()
        return out

    def hold_rerun(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 20)
        row = "SELECT event_count, noticed_at FROM holds"
        results = [self.close()]
        first = self.rows(row)[0]
        self.add(TUESDAY, 2, tag="more")
        results.append(self.close())
        second = self.rows(row)[0]
        return {
            "results": results,
            "counts": [first[0], second[0]],
            "same_start": first[1] == second[1],
        }

    def accept(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 20)
        self.close()
        self.ok(f"INSERT INTO accepts VALUES ('{TUESDAY}', 25, 60, 'on-call', 'test')")
        out: dict[str, Any] = {"accept_25_to_60": self.close()}
        self.card("accept")
        out["accept_20_to_60"] = self.close()
        return out | {"day": self.day_row(TUESDAY), "holds": self.holds()}

    def resend(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 20)
        self.close()
        added = [self.add(TUESDAY, 20, tag="r"), self.add(TUESDAY, 20, tag="r")]
        out: dict[str, Any] = {"added": added, "close": self.close()}
        return out | {"day": self.day_row(TUESDAY), "holds": self.holds()}

    def close_crash(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 20)
        self.close()  # a hold exists, so the crash also has to keep it
        self.add(TUESDAY, 40, tag="r")
        self.ok(f"DELETE FROM events WHERE event_id LIKE '{TUESDAY}-e-%'")

        def state() -> dict[str, Any]:
            days = self.rows(f"SELECT day, event_count, revision FROM days WHERE day = '{TUESDAY}'")
            return {"days": days, "published": len(self.published(TUESDAY)), "holds": self.holds()}

        with pg.session() as closer:
            closer.execute("BEGIN")
            assert self.value(f"SELECT close_day('{TUESDAY}')", closer) == "closed"
            self.kill(closer)
        out: dict[str, Any] = {"after_crash": state(), "retry": self.close()}
        out["again"] = self.close()  # the reply was lost, so the caller asks again
        return out | {"end": state()}

    def two_closers(self, unlocked: bool = False) -> dict[str, Any]:
        """The first closer stops after it has read its ids; a second closer and a loader arrive."""
        self.reset()
        self.add(TUESDAY, 40)
        if unlocked:  # the same close without its lock line
            card, old, new = CLOSE_LOCK
            body = self.cards[card]
            if old in body:
                body = body.replace(old, new)
            self.ok(body.replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION"))
        read = self.ids(TUESDAY)
        self.ok(PAUSE.format(at="INSERT ON days"))
        with self.three() as (a, b, pool):
            with self.held_back():
                first = pool.submit(self.value, f"SELECT close_day('{TUESDAY}')", a)
                self.paused(a, first)
                second = pool.submit(self.value, f"SELECT close_day('{TUESDAY}')", b)
                waiting = self.waits_on(b, second)
                if waiting == "finished":
                    second.result(timeout=40)
                self.add(TUESDAY, 1, "S2", tag="loaded")
            out: dict[str, Any] = {
                "waiting": waiting,
                "first": first.result(timeout=40),
                "second": second.result(timeout=40),
            }
        out["published_is_what_was_read"] = self.published(TUESDAY) == read
        out["days"] = self.rows(
            f"SELECT day, event_count, revision FROM days WHERE day = '{TUESDAY}'"
        )
        out["holds"] = self.holds()
        out["published_has_loaded"] = f"{TUESDAY}-loaded-001" in self.published(TUESDAY)
        out["late"] = self.ok(self.cards["late_events"])[0]
        return out

    def two_closers_without_lock(self) -> dict[str, Any]:
        return self.two_closers(unlocked=True)

    # --- late events -----------------------------------------------------------------------------

    def monday_with_late(self, late: bool = True) -> None:
        """Monday closed with 30 while one loader's transaction was open; then 3 more events."""
        self.reset()
        self.add(MONDAY, 30)
        with pg.session() as loader:
            loader.execute("BEGIN")
            self.add(MONDAY, 1, "S4", tag="inflight", conn=loader)
            assert self.close(MONDAY) == "closed"
            loader.execute("COMMIT")
        if late:
            self.add(MONDAY, 3, "S4", tag="late")

    def late(self) -> dict[str, Any]:
        self.monday_with_late()
        out: dict[str, Any] = {
            "by_id": self.card_rows("late_events"),
            "by_arrival": self.card_rows("arrival_shortcut"),
        }
        out["added"] = self.card("restate")["results"][0][0][0]
        out["day"] = self.day_row(MONDAY)
        out["added_again"] = self.restate()
        out["day_again"] = self.day_row(MONDAY)
        out["late_after"] = self.ok(self.cards["late_events"])[0]
        out["open_day"] = self.restate(TUESDAY)
        return out

    def late_ids(self) -> dict[str, Any]:
        """One day's ids: another closed day has a late event, one more arrives pre-restate."""
        self.monday_with_late()
        self.add(PAST[-1][0], 1, "S1", tag="other-day")
        out: dict[str, Any] = {"listed": self.card_rows("late_ids")}
        self.add(MONDAY, 1, "S1", tag="between")
        out["added"] = self.restate()
        out["listed_after"] = self.ok(self.cards["late_ids"])[0]
        self.reset()
        self.add(MONDAY, 3)  # loaded, never closed
        return out | {"open_day": self.ok(self.cards["late_ids"])[0]}

    def restate_crash(self) -> dict[str, Any]:
        self.monday_with_late()
        with pg.session() as job:
            job.execute("BEGIN")
            assert self.restate(conn=job) == 4
            self.kill(job)
        out: dict[str, Any] = {
            "day": self.day_row(MONDAY),
            "late": self.ok(self.cards["late_events"])[0],
        }
        out["rerun"] = self.restate()
        out["end"] = self.day_row(MONDAY)
        return out | {"noop": self.restate()}

    def two_restates(self) -> dict[str, Any]:
        """The first restate stops after inserting ids, before it updates the day."""
        out: dict[str, Any] = {}
        for name in ("commit", "commit_new_arrival", "abort"):
            self.monday_with_late()
            self.ok(PAUSE.format(at="UPDATE ON days"))
            with self.three() as (a, b, pool):
                with self.held_back():
                    first = pool.submit(self.restate, MONDAY, a)
                    self.paused(a, first)
                    second = pool.submit(self.restate, MONDAY, b)
                    waiting = self.waits_on(b, second)
                    before = self.published(MONDAY)  # what a reader sees mid-restate
                    during = [*self.stored_day_row(MONDAY), len(before)]
                    if name == "commit_new_arrival":
                        self.add(MONDAY, 1, "S1", tag="during")
                    if name == "abort":
                        self.ok(f"SELECT pg_cancel_backend({a.info.backend_pid})")
                        first.result(timeout=40)
                result = first.result(timeout=40)
                case = {
                    "waiting": waiting,
                    "during": during,
                    "first": "lost" if result == "57014" else result,
                    "second": second.result(timeout=40),
                }
            case["end"] = [*self.stored_day_row(MONDAY), len(self.published(MONDAY))]
            case["during_ids_are_the_first_30"] = before == [
                i for i in self.ids(MONDAY) if "-e-" in i
            ]
            case["end_ids_are_all_events"] = self.published(MONDAY) == self.ids(MONDAY)
            out[name] = case
        return out

    def false_positive(self) -> dict[str, Any]:
        """The close's transaction starts, a loader commits, then the close reads its ids."""
        self.reset(0)
        with pg.session() as closer:
            closer.execute("BEGIN ISOLATION LEVEL READ COMMITTED")
            closer.execute("SELECT now()")
            # an event a day old when its loader's transaction starts: its day has ended
            d = self.value(
                "INSERT INTO events (event_id, station_id, event_time) "
                "VALUES ('slow', 'S1', now() - INTERVAL '1 day') "
                "RETURNING (event_time AT TIME ZONE 'UTC')::date"
            )
            assert self.value(f"SELECT close_day('{d}')", closer) == "closed"
            closer.execute("COMMIT")
        return {
            "published": "slow" in self.published(date.fromisoformat(d)),
            "by_arrival": self.ok(self.cards["arrival_shortcut"])[0],
            "by_id": self.ok(self.cards["late_events"])[0],
            "delay": self.value("SELECT (arrived_at - event_time)::text FROM events"),
        }

    def utc_bounds(self) -> dict[str, Any]:
        self.reset(0)
        self.ok(
            "INSERT INTO events (event_id, station_id, event_time) VALUES "
            "('first', 'S1', '2026-11-24 00:00+00'), ('last', 'S1', '2026-11-24 23:59:59+00'), "
            "('offset', 'S1', '2026-11-25 01:00+02'), ('next', 'S1', '2026-11-25 00:00+00'), "
            "('before', 'S1', '2026-11-23 23:59:59+00')"
        )
        self.ok("SET timezone = 'Asia/Kolkata'")  # the close must not depend on the session's zone
        result = self.close()
        self.ok("RESET timezone")
        return {"result": result, "published": self.published(TUESDAY)}

    # --- removing a wrong event ------------------------------------------------------------------

    def remove(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 40)
        self.add(TUESDAY, 1, "S1", tag="wrong")
        wrong = f"{TUESDAY}-wrong-001"
        out: dict[str, Any] = {"open": self.drop_event(wrong), "retry": self.drop_event(wrong)}
        out["close"] = self.close()
        out["count"] = self.stored_day_row(TUESDAY)[0]
        return out | {"closed_day": self.drop_event(f"{TUESDAY}-e-001")}

    def remove_during_close(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 40)
        self.add(TUESDAY, 1, "S1", tag="wrong")
        wrong = f"{TUESDAY}-wrong-001"
        self.ok(PAUSE.format(at="INSERT ON days"))
        with self.three() as (a, b, pool):
            with self.held_back():
                closing = pool.submit(self.value, f"SELECT close_day('{TUESDAY}')", a)
                self.paused(a, closing)
                dropping = pool.submit(self.drop_event, wrong, TUESDAY, b)
                waiting = self.waits_on(b, dropping)
                if waiting == "finished":
                    dropping.result(timeout=40)
            out: dict[str, Any] = {
                "waiting": waiting,
                "close": closing.result(timeout=40),
                "drop": dropping.result(timeout=40),
            }
        out["count"] = self.stored_day_row(TUESDAY)[0]
        sql = f"SELECT count(*) FROM events WHERE event_id = '{wrong}'"
        return out | {"event_kept": self.one(sql) == 1}

    def remove_crash(self) -> dict[str, Any]:
        self.reset()
        self.add(TUESDAY, 1, "S1", tag="wrong")
        wrong = f"{TUESDAY}-wrong-001"
        with pg.session() as operator:
            operator.execute("BEGIN")
            assert self.drop_event(wrong, conn=operator) == "removed"
            self.kill(operator)
        kept = self.one(f"SELECT count(*) FROM events WHERE event_id = '{wrong}'")
        return {"after_crash": kept, "retry": self.drop_event(wrong)}

    def remove_last(self) -> dict[str, Any]:
        self.reset(0)
        self.add(TUESDAY, 1, "S1", tag="wrong")
        return {"drop": self.drop_event(f"{TUESDAY}-wrong-001"), "close": self.close()}

    # --- the calendar ----------------------------------------------------------------------------

    def calendar(self) -> dict[str, Any]:
        self.reset()
        self.ok(
            "INSERT INTO expected_days SELECT d::date, d + INTERVAL '1 day 7 hours' FROM "
            "generate_series(TIMESTAMPTZ '2026-11-25 00:00+00', '2026-11-28 00:00+00', "
            "INTERVAL '1 day') AS d"
        )
        self.add(date(2026, 11, 25), 10)
        self.close(date(2026, 11, 25))
        self.close(date(2026, 11, 26))  # no events at all
        out: dict[str, Any] = {"not_closed": self.card_rows("days_not_closed")}
        out["closed"] = [r[0] for r in self.rows("SELECT day FROM days WHERE day > '2026-11-24'")]
        out["held"] = [r[0] for r in self.rows("SELECT day FROM holds")]
        out["empty_day_close"] = self.close(date(2026, 11, 27))
        return out | {"after": self.ok(self.cards["days_not_closed"])[0]}


CASES = (
    "fixture",
    "tuesday",
    "stations",
    "stations_zero_median",
    "stations_all_zero",
    "ratio_edge",
    "quiet_edge",
    "empty_day",
    "too_early",
    "history_depth",
    "volume",
    "hold_rerun",
    "accept",
    "resend",
    "close_crash",
    "two_closers",
    "two_closers_without_lock",
    "late",
    "late_ids",
    "restate_crash",
    "two_restates",
    "false_positive",
    "utc_bounds",
    "remove",
    "remove_during_close",
    "remove_crash",
    "remove_last",
    "calendar",
)


def capture(conn: pg.Conn, drop: str = "") -> dict[str, Any]:
    p = P31(conn, drop)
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
