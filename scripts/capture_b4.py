"""B4 transformation steps: run the four steps on PostgreSQL 16 and capture what happened.

`uv run python scripts/capture_patterns.py b4` writes data/patterns/b4/captured/capture.json from
sql/patterns/b4/. Needs Docker; removes the container when done. `--mutate` writes two mutated
captures under results/batch23/ instead; run the tests on one with B4_CAPTURE=<file>.
"""

import json
import subprocess
import sys
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any

import psycopg

from sdde import pgcapture
from sdde.pgcapture import ROOT, query

SQL = ROOT / "sql" / "patterns" / "b4"
OUT = ROOT / "data" / "patterns" / "b4" / "captured" / "capture.json"
COMPOSE = ["docker", "compose", "--file", str(SQL / "compose.yml")]
CONNECT: dict[str, Any] = {"host": "127.0.0.1", "port": 55464, "user": "sdde", "dbname": "sdde"}

Conn = pgcapture.Conn
Result = dict[str, Any]
Hook = Callable[[Conn, Result], None]


class Capture:
    def __init__(self, mutant: str = "") -> None:
        self.mutant = mutant
        self.steps = {p.stem: pgcapture.steps(p) for p in SQL.glob("*.sql")}
        if mutant == "inner-join":
            create = self.steps["join"]["create"]
            assert "LEFT JOIN" in create
            self.steps["join"]["create"] = create.replace("LEFT JOIN", "JOIN")

    def sql(self, conn: Conn, file: str, step: str, params: Any = None) -> list[list[Any]]:
        return query(conn, self.steps[file][step], params)

    def case(self, conn: Conn, step: str, params: Any = None) -> list[list[Any]]:
        return self.sql(conn, "cases", step, params)

    def reset(self, conn: Conn) -> None:
        pgcapture.script(conn, SQL / "001_schema.sql")

    def state(self, conn: Conn) -> Result:
        return {name: self.case(conn, name) for name in ("totals", "rejects", "held")}

    def load(
        self,
        conn: Conn,
        after_copy: Hook | None = None,
        before_commit: Hook | None = None,
    ) -> Result:
        """One attempt in one transaction. Records each step, or the error that stopped it."""
        out: Result = {"error": None}
        first = ["copy", "lock"] if self.mutant == "copy-first" else ["lock", "copy"]
        try:
            with conn.transaction():
                for step in first:
                    self.sql(conn, "publish", step)
                if after_copy:
                    after_copy(conn, out)
                self.sql(conn, "validate", "create")
                out["checked"] = self.sql(conn, "validate", "rows")
                self.sql(conn, "clean", "create")
                out["accepted"] = self.sql(conn, "clean", "rows")
                self.sql(conn, "join", "create")
                out["joined"] = self.sql(conn, "join", "rows")
                out["join"] = self.sql(conn, "join", "in_out")
                self.sql(conn, "aggregate", "create")
                out["day_totals"] = self.sql(conn, "aggregate", "rows")
                out["counts"] = self.sql(conn, "checks", "counts")
                self.sql(conn, "checks", "check")
                self.sql(conn, "publish", "write")
                if before_commit:
                    before_commit(conn, out)
        except psycopg.Error as exc:
            out["error"] = {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}
        return out

    def run(self, conn: Conn, **hooks: Hook) -> Result:
        out = self.load(conn, **hooks)
        return out | {"after": self.state(conn)}

    def two_writers(self, conn: Conn, add_late_row: bool) -> Result:
        """Writer A holds its transaction until B is seen waiting on the day lock."""
        self.reset(conn)
        waiting: list[list[Any]] = []
        with (
            psycopg.connect(**CONNECT, autocommit=True, application_name="writer-a") as a,
            psycopg.connect(
                **CONNECT,
                autocommit=True,
                application_name="writer-b",
                options="-c statement_timeout=60s",
            ) as b,
            ThreadPoolExecutor(max_workers=1) as pool,
        ):
            futures: list[Future[Result]] = []

            def hold(_: Conn, __: Result) -> None:
                futures.append(pool.submit(self.load, b))
                waiting.extend(pgcapture.wait_until(lambda: self.case(conn, "waiting"), futures[0]))
                if add_late_row:
                    self.case(
                        conn, "add_row", {"ride_id": "r8", "station_id": "s3", "fare": "7.00"}
                    )

            first = self.load(a, before_commit=hold)
            if not futures and not self.mutant:
                raise RuntimeError(f"writer A failed before writer B started: {first['error']}")
            # A mutant may stop writer A early; record that so a test fails on it.
            second = futures[0].result(timeout=60) if futures else {"error": "never started"}
        return {"waiting": waiting, "first": first, "second": second, "after": self.state(conn)}

    def crash(self, conn: Conn) -> Result:
        """Kill the writer's session after its writes and before its commit."""
        self.reset(conn)
        seen: Result = {}
        failed = False
        victim = psycopg.connect(**CONNECT, autocommit=True)

        def kill(writer: Conn, _: Result) -> None:
            seen.update(self.state(writer))
            if self.case(conn, "terminate", {"pid": writer.info.backend_pid}) != [[True]]:
                raise RuntimeError("the writer's session did not end")

        try:
            self.load(victim, before_commit=kill)
        except psycopg.OperationalError:
            failed = True  # the rollback of a dead connection raises too
        finally:
            victim.close()
        return {
            "uncommitted_seen_by_writer": seen,
            "commit_failed": failed or victim.broken,
            "after": self.state(conn),
        }

    def cases(self, conn: Conn) -> Result:
        out: Result = {}

        def prepared(step: str = "", params: Any = None) -> None:
            self.reset(conn)
            if step:
                self.case(conn, step, params)

        def add(ride_id: str, station_id: str, fare: str) -> None:
            prepared("add_row", {"ride_id": ride_id, "station_id": station_id, "fare": fare})

        prepared()
        out["main"] = self.run(conn)

        prepared()
        try:
            self.case(conn, "naive_cast")
            raise RuntimeError("the naive cast accepted every row")
        except psycopg.DataError as exc:
            out["naive_cast"] = {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}

        add("r8", "s1", "NaN")
        out["nan_fare"] = {
            "nan_at_least_zero": self.case(conn, "nan_at_least_zero"),
            "naive_sum": self.case(conn, "nan_naive_sum"),
            "run": self.run(conn),
        }

        add("r8", "s3", "4.005")
        out["rounding"] = {"cast": self.case(conn, "round"), "run": self.run(conn)}

        add("r1", "s1", "9.00")
        out["conflict"] = self.run(conn)

        prepared()
        inner: list[list[Any]] = []
        self.load(conn, before_commit=lambda c, _: inner.extend(self.case(c, "inner_join")))
        out["inner_join"] = inner

        prepared("add_station")
        out["duplicate_station"] = self.run(conn)

        prepared()
        out["rerun"] = [self.run(conn), self.run(conn)]

        out["crash_before_commit"] = self.crash(conn)

        prepared()
        seen: Result = {}

        def fail(writer: Conn, _: Result) -> None:
            seen.update(self.state(writer))
            self.case(writer, "forced_failure")

        run = self.run(conn, before_commit=fail)
        out["failed_check"] = run | {"uncommitted_seen_by_writer": seen}

        out["second_writer"] = self.two_writers(conn, add_late_row=False)

        prepared()
        with psycopg.connect(**CONNECT, autocommit=True) as other:

            def arrive(_: Conn, __: Result) -> None:
                row = {"ride_id": "r8", "station_id": "s3", "fare": "7.00"}
                self.case(other, "add_row", row)

            first = self.run(conn, after_copy=arrive)
        out["late_row_mid_load"] = {"first": first, "next": self.run(conn)}

        out["late_attempt"] = self.two_writers(conn, add_late_row=True)

        prepared("clear_day")
        out["empty_day"] = {
            "sum_and_naive_check": self.case(conn, "null_sum"),
            "run": self.run(conn),
        }

        prepared("clear_day")
        for fare in ("4.00", "9.00"):
            self.case(conn, "add_row", {"ride_id": "r1", "station_id": "s1", "fare": fare})
        out["all_held"] = self.run(conn)

        out["reject_limit"] = {}
        for bad in (0, 50, 51, 100):
            prepared("clear_day")
            self.case(conn, "reject_rows", {"bad": bad})
            out["reject_limit"][str(bad)] = self.run(conn)
        return out


def main(mutate: bool = False) -> int:
    mutants = ["inner-join", "copy-first"] if mutate else [""]
    results: dict[str, Result] = {}
    try:
        subprocess.run([*COMPOSE, "up", "--detach", "--wait", "--wait-timeout", "180"], check=True)
        with psycopg.connect(**CONNECT, autocommit=True) as conn:
            version = query(conn, "SHOW server_version")[0][0].split()[0]
            files = {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))}
            for mutant in mutants:
                head = {"server_version": version, "sql": files}
                results[mutant] = head | Capture(mutant).cases(conn)
    except (OSError, RuntimeError, subprocess.CalledProcessError, psycopg.Error) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    finally:
        subprocess.run([*COMPOSE, "down", "--volumes"], check=False)
    for mutant, result in results.items():
        out = ROOT / "results" / "batch23" / f"mutant-b4-{mutant}.json" if mutant else OUT
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {out.relative_to(ROOT).as_posix()} (PostgreSQL {result['server_version']})")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
