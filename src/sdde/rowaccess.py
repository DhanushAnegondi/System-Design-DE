"""P23 row and column access on PostgreSQL 16: the cases of content/claims/p23.md, each role on its
own login. The printable SQL is sql/patterns/p23/cards.sql and is sent as the file holds it.
`drop` removes one guard (a mutation run)."""

import time
from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, suppress
from typing import Any, LiteralString, cast

import psycopg

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p23"
IDS = "SELECT ride_id FROM rides ORDER BY ride_id"
COUNT = "SELECT count(*) FROM rides"
TOTALS = "SELECT zone, rides, complete FROM zone_day_total ORDER BY zone"
SET_ZONE = "SELECT set_config('app.zone', %s, true)"
LOADER_ALL = "CREATE POLICY loader_all ON rides FOR ALL TO loader USING (true) WITH CHECK (true);"
LOAD_Z2 = (
    "INSERT INTO rides VALUES ('z2','r4','2026-03-01','d@example.com',40,true), "
    "('z2','r5','2026-03-01','e@example.com',50,false) ON CONFLICT (zone, ride_id) DO NOTHING",
    "INSERT INTO ride_load VALUES ('2026-03-01','z2') ON CONFLICT (ride_day, zone) DO NOTHING",
)
# guard -> (card, text to replace, replacement)
MUTATIONS = {
    "owner_view": ("view_invoker", "ALTER VIEW ride_list SET (security_invoker = true);\n", ""),
    "no_to_support": ("support_repair", " TO support", ""),
    "loader_no_select": (
        "rollout",
        "FOR ALL TO loader USING (true) WITH CHECK (true)",
        "FOR INSERT TO loader WITH CHECK (true)",
    ),
    "no_row_security_off": ("publish", "SET LOCAL row_security = off;\n", ""),
    "no_load_record": (
        "publish",
        "SELECT l.zone, l.ride_day, count(r.ride_id)::int AS rides\n"
        "    FROM ride_load AS l\n"
        "    LEFT JOIN rides AS r ON r.zone = l.zone AND r.ride_day = l.ride_day\n"
        "    WHERE l.ride_day = DATE '2026-03-01'\n"
        "    GROUP BY l.zone, l.ride_day;",
        "SELECT zone, ride_day, count(ride_id)::int AS rides\n"
        "    FROM rides\n"
        "    WHERE ride_day = DATE '2026-03-01'\n"
        "    GROUP BY zone, ride_day;",
    ),
    "no_lock": ("publish", "SELECT pg_advisory_xact_lock(230023);\n", ""),
    "no_superusers": ("bypassers", "rolsuper OR ", ""),
}
GUARDS = (*MUTATIONS, "session_set_config", "no_zone_index")


def attempt(conn: pg.Conn, statement: str, params: Any = None) -> dict[str, Any]:
    """One statement under a savepoint: rows and row count, or SQLSTATE and message."""
    try:
        with conn.transaction():
            cur = conn.execute(cast("LiteralString", statement), params)
            rows = [[pg.plain(v) for v in r] for r in cur.fetchall()] if cur.description else []
            return {"row_count": cur.rowcount, "rows": rows}
    except psycopg.Error as exc:
        return {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}


def column(conn: pg.Conn, statement: str = IDS) -> list[Any]:
    return [row[0] for row in pg.query(conn, statement)]


def count(conn: pg.Conn, relation: str = "rides") -> int:
    return pg.query(conn, f"SELECT count(*) FROM {relation}")[0][0]


@contextmanager
def role(name: str) -> Generator[pg.Conn]:
    params: dict[str, Any] = pg.CONNECT | {"user": name}
    with psycopg.connect(**params, autocommit=True) as conn:
        conn.execute("SET statement_timeout = '60s'")
        yield conn


class P23:
    def __init__(self, admin: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        self.admin, self.drop, self.cards = admin, drop, pg.steps(SQL / "cards.sql")
        if drop in MUTATIONS:
            name, old, new = MUTATIONS[drop]
            assert self.cards[name].count(old) == 1, drop
            self.cards[name] = self.cards[name].replace(old, new)
        self.ran: dict[str, dict[str, Any]] = {}

    def reset(self) -> None:
        pg.script(self.admin, SQL / "001_schema.sql")

    def card(self, name: str, conn: pg.Conn | None = None) -> dict[str, Any]:
        """The card's text in one send, as a SQL client would run it."""
        conn = conn or self.admin
        out: dict[str, Any] = {"role": conn.info.user, "sql": self.cards[name]}
        try:
            cur = conn.execute(cast("LiteralString", self.cards[name]))
            results: list[Any] = []
            while True:
                if cur.description:
                    results.append([[pg.plain(v) for v in r] for r in cur.fetchall()])
                if not cur.nextset():
                    break
            out["results"] = results
        except psycopg.Error as exc:
            conn.rollback()
            out |= {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}
        self.ran[name] = out
        return out

    def setup(self) -> None:
        self.reset()
        self.card("rollout")

    def set_zone(self, conn: pg.Conn, zone: str) -> None:
        sql = SET_ZONE
        if self.drop == "session_set_config":
            sql = sql.replace("true", "false")
        conn.execute(cast("LiteralString", sql), [zone])

    def zoned(self, conn: pg.Conn, zone: str, statement: str = IDS) -> list[Any]:
        """One request: BEGIN, the zone, the query, COMMIT."""
        with conn.transaction():
            self.set_zone(conn, zone)
            return column(conn, statement)

    # --- cases -----------------------------------------------------------------------------------

    def request(self) -> dict[str, Any]:
        self.reset()
        with role("ops_api") as api:
            out: dict[str, Any] = {"before_row_security": column(api)}
            self.admin.execute("ALTER TABLE rides ENABLE ROW LEVEL SECURITY")
            out["enabled_no_policy"] = column(api)
            self.card("rollout")
            out |= {"z1": self.zoned(api, "z1"), "z2": self.zoned(api, "z2")}
        with role("ops_api") as clean:
            out["nothing"] = column(clean)
        return out

    def pool(self) -> dict[str, Any]:
        """One connection reused, as a pool would."""
        self.setup()
        with role("ops_api") as api:
            self.zoned(api, "z1")
            out: dict[str, Any] = {"after_local": column(api)}
            api.execute("SET app.zone = 'z1'")
            out["session_z1"] = column(api)
            out["local_z2"] = self.zoned(api, "z2")
            out["session_again"] = column(api)
        with role("ops_api") as api:
            out["api_sets_z2"] = self.zoned(api, "z2")
        return out

    def analyst(self) -> dict[str, Any]:
        self.setup()
        with role("ana") as new, role("ana") as old:
            old.execute("BEGIN ISOLATION LEVEL REPEATABLE READ")
            column(old)
            out: dict[str, Any] = {
                "before": column(new),
                "write_mapping": attempt(new, "INSERT INTO staff_zone VALUES ('ana', 'z2')"),
            }
            self.admin.execute("DELETE FROM staff_zone WHERE staff = 'ana'")
            out["new_statement"] = column(new)
            out["old_snapshot"] = column(old)
            self.card("end_sessions")
            deadline = time.monotonic() + 20
            while self.card("sessions_left")["results"][0][0][0] and time.monotonic() < deadline:
                time.sleep(0.05)
            out["sessions_left"] = self.ran["sessions_left"]["results"][0][0][0]
            for conn in (new, old):  # both were ended by the server
                with suppress(psycopg.Error):
                    conn.close()
        return out

    def with_check(self) -> dict[str, Any]:
        self.setup()
        with role("ops_api") as api, api.transaction():
            self.set_zone(api, "z1")
            move = attempt(api, "UPDATE rides SET zone = 'z2' WHERE ride_id = 'r1'")
            other = attempt(api, "UPDATE rides SET fare = 1 WHERE ride_id = 'r4'")
        after = pg.query(self.admin, "SELECT zone, fare FROM rides WHERE ride_id = 'r1'")
        return {"move_r1": move, "r1_after": after, "update_r4": other["row_count"]}

    def view_and_force(self) -> tuple[dict[str, Any], dict[str, Any]]:
        self.setup()
        rows = "SELECT count(*) FROM ride_list"
        with role("ops_api") as api, role("view_only") as viewer:
            view: dict[str, Any] = {
                "api_definer": self.zoned(api, "z1", rows)[0],
                "view_only_definer": self.zoned(viewer, "z1", rows)[0],
            }
            self.admin.execute("ALTER TABLE rides FORCE ROW LEVEL SECURITY")
            force: dict[str, Any] = {"owner_view_rows": self.zoned(api, "z1", rows)[0]}
            self.admin.execute("SET ROLE rides_owner")  # the owner has no login
            update = "UPDATE rides SET fare = fare + 1"
            force["owner_update"] = attempt(self.admin, update)["row_count"]
            self.admin.execute("SET row_security = off")
            force["owner_update_row_security_off"] = attempt(self.admin, update)
            self.admin.execute("RESET row_security")
            self.admin.execute("RESET ROLE")
            self.admin.execute("ALTER TABLE rides NO FORCE ROW LEVEL SECURITY")
            self.admin.execute("ALTER VIEW ride_list SET (security_invoker = true)")
            with viewer.transaction():
                self.set_zone(viewer, "z1")
                view["view_only_invoker_ungranted"] = attempt(viewer, rows)
            self.admin.execute("ALTER VIEW ride_list RESET (security_invoker)")
            self.card("view_invoker")
            view["api_invoker"] = self.zoned(api, "z1", rows)[0]
            view["view_only_granted"] = self.zoned(viewer, "z1", rows)[0]
        return view, force

    def policies(self) -> dict[str, Any]:
        self.setup()
        with role("ops_api") as api, role("support") as support:
            self.card("support_policy")
            out: dict[str, Any] = {"without_to": self.zoned(api, "z1")}
            self.card("support_repair")
            out |= {"api_after_to": self.zoned(api, "z1"), "support": column(support)}
        only = "AS RESTRICTIVE FOR SELECT"
        self.admin.execute(f"CREATE POLICY narrow ON rides {only} TO ops_api USING (has_ticket)")
        self.admin.execute(f"CREATE POLICY lone ON rides {only} TO restricted_only USING (true)")
        with role("ops_api") as api, role("restricted_only") as lone:
            out["with_restrictive"] = self.zoned(api, "z1")
            out["restrictive_only"] = column(lone)
        return out

    def columns(self) -> dict[str, Any]:
        self.setup()
        self.admin.execute("REVOKE SELECT (rider_email) ON rides FROM ops_api")
        email = "SELECT rider_email FROM rides"
        with role("ops_api") as api:
            out: dict[str, Any] = {"column_revoke_only": len(self.zoned(api, "z1", email))}
        self.card("column_grant")
        with role("ops_api") as api:
            self.card("email_refused", api)
            self.card("count_per_zone", api)
            self.card("request", api)
            with api.transaction():
                self.set_zone(api, "z1")
                out["star"] = attempt(api, "SELECT * FROM rides")
                out["email"] = attempt(api, email)
                out["email_filter"] = attempt(
                    api, "SELECT ride_id FROM rides WHERE rider_email = 'a@example.com'"
                )
                out["view_email"] = attempt(api, "SELECT rider_email FROM ride_list")
            out["count_by_zone"] = self.ran["count_per_zone"]["results"][-1]
        self.admin.execute("GRANT ops_group TO ops_api")
        for name, grantee in (("through_group", "ops_group"), ("through_public", "PUBLIC")):
            self.admin.execute(cast("LiteralString", f"GRANT SELECT ON rides TO {grantee}"))
            with role("ops_api") as api:
                readable = len(self.zoned(api, "z1", email))
                self.admin.execute(cast("LiteralString", f"REVOKE SELECT ON rides FROM {grantee}"))
                out[name] = {"readable": readable, "after_revoke": attempt(api, email)}
        return out

    def loader_policy(self) -> str:
        """The rollout's own loader policy statement, as sent (mutated in a mutation run)."""
        return next(s for s in self.cards["rollout"].splitlines() if "loader_all" in s)

    def loader(self) -> tuple[dict[str, Any], dict[str, Any]]:
        self.setup()
        with role("loader") as conn:
            first: dict[str, Any] = {"after_rollout": attempt(conn, self.cards["load"])}
        self.admin.execute("DROP POLICY loader_all ON rides")
        self.admin.execute(
            "CREATE POLICY loader_in ON rides FOR INSERT TO loader WITH CHECK (true)"
        )
        new = "INSERT INTO rides VALUES ('z1', %s, '2026-03-01', 'n@example.com', 5, false)"
        upsert = new + " ON CONFLICT (zone, ride_id) DO NOTHING"
        with role("loader") as conn:
            out: dict[str, Any] = first | {
                "insert_only_plain": attempt(conn, new, ["n1"])["row_count"],
                "insert_only_conflict": attempt(conn, upsert, ["n2"]),
            }
        self.admin.execute("DROP POLICY loader_in ON rides")
        self.admin.execute("DELETE FROM rides WHERE ride_id IN ('r6', 'r7')")
        self.admin.execute(cast("LiteralString", self.loader_policy()))
        before = count(self.admin)
        with role("loader") as conn:
            for name in ("first_load", "second_load"):
                self.card("load", conn)
                now = count(self.admin)
                out[name], before = now - before, now
            out["update_not_granted"] = attempt(conn, "UPDATE rides SET fare = 0")
            self.admin.execute("REVOKE SELECT ON rides FROM loader")
            out["conflict_without_select"] = attempt(conn, upsert, ["n3"])
            self.admin.execute("GRANT SELECT ON rides TO loader")
        return out, self.loader_race()

    def loader_race(self) -> dict[str, Any]:
        """Two loaders of one file, then a file aborted halfway and rerun."""
        file = self.cards["load"].replace("'r6'", "'r8'").replace("'r7'", "'r9'")
        mine = "SELECT count(*) FROM rides WHERE ride_id IN ('r8', 'r9')"
        with role("loader") as a, role("loader") as b, ThreadPoolExecutor(max_workers=1) as pool:
            with a.transaction():
                first = attempt(a, file)
                done = pool.submit(attempt, b, file)
                waiting = "finished"
                with suppress(RuntimeError):
                    waiting = pg.wait_until(lambda: self.lock_wait(b), done)[0]
            second = done.result(timeout=30)
        out: dict[str, Any] = {
            "waiting": waiting,
            "first_inserted": first.get("row_count"),
            "second_inserted": second.get("row_count"),
            "rows": column(self.admin, mine)[0],
        }
        self.admin.execute("DELETE FROM rides WHERE ride_id IN ('r8', 'r9')")
        with role("loader") as conn:
            with suppress(pg.Crash), conn.transaction():
                attempt(conn, file)
                raise pg.Crash
            out["after_abort"] = column(self.admin, mine)[0]
            attempt(conn, file)
            out["rerun"] = column(self.admin, mine)[0]
        return out

    def lock_wait(self, conn: pg.Conn) -> list[Any]:
        sql = "SELECT locktype, pg_blocking_pids(pid) FROM pg_locks WHERE pid = %s AND NOT granted"
        rows = pg.query(self.admin, sql, [conn.info.backend_pid])
        return rows[0] if rows else []

    def bypass(self) -> dict[str, Any]:
        self.setup()
        off = "SET row_security = off"
        with role("report_plain") as plain:
            out: dict[str, Any] = {"report_plain": count(plain)}
            self.card("report_guard", plain)
            out["plain_off"] = self.ran["report_guard"]
            self.admin.execute("CREATE POLICY everything ON rides TO report_plain USING (true)")
            plain.execute(off)
            out["plain_off_allow_all"] = attempt(plain, COUNT)
            self.admin.execute("INSERT INTO ride_load VALUES ('2026-03-01', 'z1')")
            out["plain_off_disabled_table"] = count(plain, "ride_load")
        with role("report") as report:
            report.execute(off)
            out["report"] = column(report, "SELECT count(ride_id) FROM rides")[0]
        with role("deployer") as deployer:
            out["owner_member"] = count(deployer)
        with role("member_of_bypass") as member:
            out["member"] = count(member)
            member.execute("SET ROLE bypass_group")
            out["member_after_set_role"] = count(member)
        return out

    def totals(self) -> dict[str, Any]:
        self.setup()
        self.admin.execute(
            "INSERT INTO zone_day_total VALUES "
            "('z1','2026-03-01',3,true), ('z2','2026-03-01',2,true)"
        )
        zones = "SELECT zone FROM zone_day_total ORDER BY zone"
        with role("ops_api") as api:
            out = {"without_policy": self.zoned(api, "z1", zones)}
            self.card("totals_policy")
            out["with_policy"] = self.zoned(api, "z1", zones)
        return out

    # --- publish ---------------------------------------------------------------------------------

    def publish_fixture(self, zones: tuple[str, ...], total: tuple[str, int]) -> None:
        self.setup()
        # unmutated: the fixture's own loads must work in every mutation run
        self.admin.execute("DROP POLICY loader_all ON rides")
        self.admin.execute(LOADER_ALL)
        self.card("totals_policy")
        self.admin.execute("DELETE FROM rides WHERE zone = 'z2'")
        for zone in zones:
            self.admin.execute("INSERT INTO ride_load VALUES ('2026-03-01', %s)", [zone])
        self.admin.execute("INSERT INTO zone_list VALUES ('z1'), ('z2'), ('z3'), ('z4')")
        self.admin.execute(
            "INSERT INTO zone_day_total VALUES (%s, '2026-03-01', %s, true)", list(total)
        )

    def statements(self) -> list[str]:
        """The publish card, one statement at a time, so a second session can act between two."""
        return [s for s in self.cards["publish"].split(";\n") if s.rstrip(";") != "COMMIT"]

    def send(self, conn: pg.Conn, parts: list[str]) -> list[Any]:
        rows: list[Any] = []
        for part in parts:
            cur = conn.execute(cast("LiteralString", part))
            if cur.description:
                rows = [list(r) for r in cur.fetchall()]
        return rows

    def split_publish(self) -> tuple[list[str], list[str]]:
        """Before and from the first DELETE: the set is materialized, nothing replaced yet."""
        parts = self.statements()
        cut = next(i for i, s in enumerate(parts) if s.startswith("DELETE"))
        return parts[:cut], parts[cut:]

    def totals_rows(self) -> list[list[Any]]:
        return pg.query(self.admin, TOTALS)

    def paused(self) -> dict[str, Any]:
        self.publish_fixture(("z1", "z3"), ("z4", 7))
        head, tail = self.split_publish()
        with role("report") as a, role("loader") as loader:
            self.send(a, head)
            before = count(self.admin)
            with loader.transaction():
                for statement in LOAD_Z2:
                    loader.execute(cast("LiteralString", statement))
            late = count(self.admin) - before
            missing = self.send(a, tail)
            a.execute("COMMIT")
            first = self.totals_rows()
            self.card("publish", a)
        return {
            "late_loaded": late,
            "first": first,
            "first_missing": [r[0] for r in missing],
            "second": self.totals_rows(),
            "second_missing": [r[0] for r in self.ran["publish"].get("results", [[]])[-1]],
        }

    def two_runners(self) -> dict[str, Any]:
        self.publish_fixture(("z1", "z3"), ("z4", 7))
        head, tail = self.split_publish()
        with role("report") as a, role("report") as b, ThreadPoolExecutor(max_workers=1) as pool:
            self.send(a, head)
            done = pool.submit(b.execute, cast("LiteralString", self.cards["publish"]))
            waiting: Any = "finished"
            with suppress(RuntimeError, psycopg.Error):
                locktype, blockers = pg.wait_until(lambda: self.lock_wait(b), done)
                waiting = {
                    "locktype": locktype,
                    "blocked_by_first": a.info.backend_pid in blockers,
                }
            self.send(a, tail)
            a.execute("COMMIT")
            with suppress(psycopg.Error):
                done.result(timeout=30)
        return {"waiting": waiting, "rows": self.totals_rows()}

    def aborted(self) -> dict[str, Any]:
        self.publish_fixture(("z1",), ("z4", 7))
        self.admin.execute("INSERT INTO zone_day_total VALUES ('z1', '2026-03-01', 3, true)")
        parts = self.statements()
        cut = next(i for i, s in enumerate(parts) if s.startswith("INSERT"))
        with role("report") as a:
            self.send(a, parts[:cut])  # the DELETE has run, the INSERT has not
            inside = [list(r) for r in a.execute(TOTALS).fetchall()]
            outside = self.totals_rows()  # another session, while the transaction is open
            a.execute("ROLLBACK")
        return {"inside": inside, "outside": outside, "after": self.totals_rows()}

    def hidden_job(self) -> dict[str, Any]:
        self.publish_fixture(("z1",), ("z1", 3))
        self.admin.execute(
            "CREATE POLICY job ON zone_day_total TO report_plain USING (true) WITH CHECK (true)"
        )
        with role("report_plain") as plain:
            run = dict(self.card("publish", plain))
        self.ran.pop("publish")
        return {"run": {"sqlstate": None, "message": ""} | run, "total": self.totals_rows()}

    def publish(self) -> dict[str, Any]:
        hidden = self.hidden_job()
        aborted = self.aborted()
        two = self.two_runners()
        return {
            "hidden_job": hidden,
            "aborted": aborted,
            "two_runners": two,
            "paused": self.paused(),  # last: its publish card is the one recorded
        }

    # --- keys, rollout, plan, catalogs -----------------------------------------------------------

    def unique(self) -> dict[str, Any]:
        insert = "INSERT INTO rides VALUES (%s, %s, '2026-03-01', 'x@example.com', 1, false)"
        out: dict[str, Any] = {}
        for shape in ("single_column", "composite"):
            self.reset()
            if shape == "single_column":
                self.admin.execute(
                    "ALTER TABLE rides DROP CONSTRAINT rides_pkey, ADD PRIMARY KEY (ride_id)"
                )
            self.admin.execute(
                "CREATE POLICY writer ON rides TO zone_writer "
                "USING (zone = nullif(current_setting('app.zone', true), ''))"
            )
            self.admin.execute("ALTER TABLE rides ENABLE ROW LEVEL SECURITY")
            with role("zone_writer") as writer, writer.transaction():
                self.set_zone(writer, "z1")
                result = attempt(writer, insert, ["z1", "r4"])  # r4 is a z2 ride
                if shape == "single_column":
                    out[shape] = result
                else:
                    out[shape] = result.get("row_count")
                    out["other_zone"] = attempt(writer, insert, ["z2", "r9"])
        return out

    def rollout_aborted(self) -> dict[str, Any]:
        self.reset()
        half = self.cards["rollout"].removesuffix("COMMIT;")
        assert half != self.cards["rollout"]
        with role("sdde") as conn:
            conn.execute(cast("LiteralString", half))
            conn.execute("ROLLBACK")
        policies = pg.query(self.admin, "SELECT count(*) FROM pg_policies")[0][0]
        enabled = pg.query(
            self.admin, "SELECT relrowsecurity FROM pg_class WHERE oid = 'rides'::regclass"
        )[0][0]
        return {"policies": policies, "row_security": enabled}

    def explain(self) -> dict[str, Any]:
        with role("ops_api") as api, api.transaction():
            self.set_zone(api, "z1")
            plan = pg.query(api, f"EXPLAIN (COSTS OFF, FORMAT JSON) {IDS}")[0][0][0]["Plan"]
            ids = sorted(column(api, "SELECT ride_id FROM rides"))
        nodes: list[dict[str, Any]] = [plan]
        for node in nodes:  # grows while walked: every node of the tree once
            nodes += node.get("Plans", [])
        indexes = "SELECT indexname FROM pg_indexes WHERE tablename = 'rides' ORDER BY 1"
        return {
            "indexes": column(self.admin, indexes),
            "nodes": [n["Node Type"] for n in nodes],
            "index_used": [n["Index Name"] for n in nodes if "Index Name" in n],
            "plan": plan,
            "ids": ids,
        }

    def plan(self) -> dict[str, Any]:
        self.reset()
        self.admin.execute(
            "ALTER TABLE rides DROP CONSTRAINT rides_pkey, ADD PRIMARY KEY (ride_id)"
        )
        self.admin.execute("TRUNCATE rides")
        self.admin.execute(
            "INSERT INTO rides SELECT 'z' || (1 + g % 200), 'g' || g, '2026-03-01', "
            "'g@example.com', 1, false FROM generate_series(1, 20000) AS g"
        )
        self.admin.execute("ANALYZE rides")
        self.card("rollout")
        out = {"without_zone_index": self.explain()}
        if self.drop != "no_zone_index":
            self.admin.execute("CREATE INDEX rides_zone_idx ON rides (zone, ride_id)")
            self.admin.execute("ANALYZE rides")
        return out | {"with_zone_index": self.explain()}

    def catalogs(self) -> None:
        self.setup()
        for name in ("support_policy", "support_repair", "totals_policy"):
            self.card(name)
        with role("ops_api") as api:
            for name in ("rls_on", "policies", "bypassers", "owner_members"):
                self.card(name, api)

    def capture(self) -> dict[str, Any]:
        isolation = pg.query(self.admin, "SHOW transaction_isolation")[0][0]
        out: dict[str, Any] = {"isolation": isolation}
        for name in ("request", "pool", "analyst", "with_check"):
            out[name] = getattr(self, name)()
        out["view"], out["force"] = self.view_and_force()
        out["policies"] = self.policies()
        out["columns"] = self.columns()
        out["loader"], out["loader_race"] = self.loader()
        for name in ("bypass", "totals", "publish", "unique", "rollout_aborted", "plan"):
            out[name] = getattr(self, name)()
        self.catalogs()
        return out | {"cards": self.ran}


def capture(conn: psycopg.Connection[Any], drop: str = "") -> dict[str, Any]:
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))}
    return {"sql": sql} | P23(conn, drop).capture()
