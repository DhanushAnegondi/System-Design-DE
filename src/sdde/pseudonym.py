"""P22 anonymize or pseudonymize on PostgreSQL 16: loader, erasure, key change, and the cases of
content/claims/p22.md. `drop` removes one guard (a mutation run)."""

from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import suppress
from typing import Any, LiteralString, cast

import psycopg

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "patterns" / "p22"
Q = pg.steps(SQL / "steps.sql")
GUARDS = (
    "normalize",
    "no_having",
    "count_star",
    "version_filter",
    "expansion_replaces",
    "loader_lock",
)
ASHA = "asha@example.com"
# demo values, committed on purpose
PARAMS: dict[str, Any] = {"k1": "k1", "k2": "k2", "lock": 220022, "email": ASHA}
EVERY = ["day1", "late"]  # a replay of all raw rows of zone z1
HAVING = "HAVING count(DISTINCT token) < 5\n"


def mutated(text: str, old: str, new: str) -> str:
    assert text.count(old) == 1, f"mutation target not found once: {old!r}"
    return text.replace(old, new)


class P22:
    def __init__(self, conn: pg.Conn, drop: str = "") -> None:
        assert drop in ("", *GUARDS)
        self.conn, self.drop, self.q = conn, drop, dict(Q)
        if drop in ("no_having", "count_star"):
            new = "" if drop == "no_having" else "HAVING count(*) < 5\n"
            self.q["small_cells"] = mutated(Q["small_cells"], HAVING, new)
        if drop == "version_filter":
            self.q["convert"] = mutated(Q["convert"], "\nWHERE key_version = 1", "")
        schema = (SQL / "001_schema.sql").read_text(encoding="utf-8")
        if drop == "normalize":
            schema = mutated(schema, "lower(btrim(email))", "email")
        conn.execute(cast("LiteralString", schema))

    def do(self, name: str, conn: pg.Conn | None = None, **params: Any) -> int:
        statement = cast("LiteralString", self.q[name])
        return (conn or self.conn).execute(statement, PARAMS | params).rowcount

    def rows(self, name: str, conn: pg.Conn | None = None, **params: Any) -> list[list[Any]]:
        return pg.query(conn or self.conn, self.q[name], PARAMS | params)

    def one(self, name: str, **params: Any) -> Any:
        return self.rows(name, **params)[0][0]

    def record(self, name: str) -> dict[str, Any]:
        out = pg.run(self.conn, self.q[name], PARAMS)
        assert out["row_count"] == 1
        return dict(zip(out["columns"], out["rows"][0], strict=True))

    # --- the three writers ---------------------------------------------------------------------

    def insert(self, conn: pg.Conn, version: int, batches: list[str]) -> int:
        """The loader's two statements inside the caller's transaction."""
        if self.drop != "loader_lock":
            self.do("lock_shared", conn)
        return self.do(f"load_v{version}", conn, batches=batches)

    def load(self, version: int, batches: list[str], conn: pg.Conn | None = None) -> int:
        conn = conn or self.conn
        with conn.transaction():
            return self.insert(conn, version, batches)

    def forget(self, conn: pg.Conn, versions: tuple[int, ...]) -> None:
        """Erasure inside the caller's transaction: the lock first, as its own statement."""
        self.do("lock", conn)
        for version in versions:
            self.do(f"block_v{version}", conn)
            self.do(f"delete_v{version}", conn)

    def erase(self, versions: tuple[int, ...] = (1,), conn: pg.Conn | None = None) -> None:
        conn = conn or self.conn
        with conn.transaction():
            self.forget(conn, versions)

    def expand(self) -> int:
        with self.conn.transaction():
            self.do("lock")
            added = self.do("expand")
            if self.drop == "expansion_replaces":
                self.do("prune")
            return added

    def reset(self) -> None:
        self.do("reset")
        assert self.load(1, ["day1"]) == 23

    def gone(self) -> dict[str, int]:
        return {"asha_rows": self.one("rows_of")}

    # --- two sessions --------------------------------------------------------------------------

    def waiting_or_done(self, other: pg.Conn, done: Future[Any]) -> Any:
        pid = other.info.backend_pid
        with suppress(RuntimeError):
            return pg.wait_until(lambda: self.rows("waiting", pid=pid), done)[0]
        assert done.done(), "the other session neither waited nor finished"
        return "finished"

    def mapping(self) -> dict[str, Any]:
        email = "new.rider@example.com"
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            b.execute("SET statement_timeout = '30s'")
            with b.transaction():
                with a.transaction():
                    first = self.rows("map_insert", a, email=email)
                    done = pool.submit(self.rows, "map_insert", b, email=email)
                    waiting = self.waiting_or_done(b, done)
                    first_token = self.rows("map_read", a, email=email)[0][0]
                second = done.result(timeout=30)
                second_token = self.rows("map_read", b, email=email)[0][0]
        return {
            "waiting": waiting,
            "first_returned": len(first),
            "second_returned": len(second),
            "mapping_rows": self.one("map_rows", email=email),
            "same_token": first_token == second_token,
            "uuid_version": first_token[14],
        }

    def loader_first(self) -> dict[str, Any]:
        """The loader pauses after its INSERT and before its COMMIT; erasure starts then."""
        self.reset()
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            b.execute("SET statement_timeout = '30s'")
            with a.transaction():
                self.insert(a, 1, ["late"])
                done = pool.submit(self.erase, (1,), b)
                seen = self.waiting_or_done(b, done)
            done.result(timeout=30)
        return {"erasure": seen, **self.gone()}

    def erasure_first(self) -> dict[str, Any]:
        self.reset()
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            a.execute("SET statement_timeout = '30s'")
            with b.transaction():
                self.forget(b, (1,))
                done = pool.submit(self.load, 1, ["late"], a)
                seen = self.waiting_or_done(a, done)
            inserted = done.result(timeout=30)
        return {"loader": seen, "inserted": inserted, **self.gone()}

    def two_loaders(self) -> dict[str, Any]:
        self.reset()
        with pg.session() as a, pg.session() as b:
            b.execute("SET lock_timeout = '2s'")  # a wait would raise 55P03
            with a.transaction():
                self.insert(a, 1, ["z2"])
                return {"second_inserted": self.load(1, ["late"], b)}

    # --- the cases -----------------------------------------------------------------------------

    def release(self) -> dict[str, Any]:
        self.reset()
        released = self.rows("release_wide")
        return {
            "ten_year_cells": self.rows("ten_year_cells"),
            "below_5": self.rows("small_cells"),
            "released": released,
            "released_total": sum(row[2] for row in released),
        }

    def suppressed(self) -> dict[str, Any]:
        self.reset()
        published = self.rows("release_ten_years")
        total = self.rows("totals", zone="z1")[0][0]
        shown = sum(row[2] for row in published)
        return {
            "published": published,
            "printed_total": total,
            "recovered": total - shown,
            "sum_of_published": shown,
        }

    def many_trips(self) -> dict[str, Any]:
        self.reset()
        self.load(1, ["z2"])
        riders, trips = self.rows("totals", zone="z2")[0]
        return {"riders": riders, "trips": trips, "below_5": self.rows("small_cells")}

    def mixed_versions(self) -> dict[str, Any]:
        self.reset()
        self.load(1, ["z3_old"])
        self.load(2, ["z3_new"])  # loaders switched, the UPDATE not run yet
        out = {
            "riders": self.one("z3_riders"),
            "tokens": self.rows("totals", zone="z3")[0][0],
            "below_5": self.rows("small_cells"),
        }
        self.do("convert")
        return out | {"below_5_converted": self.rows("small_cells")}

    def convert(self) -> dict[str, Any]:
        self.reset()
        self.expand()
        out: dict[str, Any] = {"first_run": self.do("convert"), "second_run": self.do("convert")}
        out["version_1_left"] = self.one("version_1_left")
        out["rows"] = self.rows("converted_rows")
        out["late_inserted"] = self.load(1, ["one_late"])  # a version 1 loader still running
        out["after_late_run"] = self.do("convert")
        return out | {"version_1_left_after": self.one("version_1_left")}

    def erased_then_convert(self) -> dict[str, Any]:
        self.reset()
        self.erase()
        self.expand()
        out: dict[str, Any] = {"block_versions": [r[1] for r in self.rows("block_list")]}
        out["converted"] = self.do("convert")
        self.do("prune")
        out["block_versions_after_prune"] = [r[1] for r in self.rows("block_list")]
        self.load(2, EVERY)
        return out | {"after_replay": self.gone()}

    def late_loader(self, version: int) -> dict[str, Any]:
        """An erased rider, the version 2 block entries added, then a loader before the UPDATE."""
        self.reset()
        self.erase()
        self.expand()
        return {"inserted": self.load(version, EVERY), **self.gone()}

    def dual_erasure(self) -> dict[str, Any]:
        self.reset()
        self.expand()
        self.erase((1, 2))
        added = self.expand()
        out = {"block": self.rows("block_list"), "expansion_added": added}
        self.load(1, EVERY)
        self.load(2, EVERY)
        return out | {"after_both_loaders": self.gone()}

    def order(self) -> dict[str, Any]:
        """An erasure that lands between the two first steps of the key change, in both orders."""
        self.reset()
        self.erase((1, 2))  # erasure already switched to both forms
        self.expand()
        self.load(2, EVERY)
        switched_first = self.gone()
        self.reset()
        self.expand()
        self.erase((1,))  # erasure not switched yet
        self.load(2, EVERY)
        return {"erasure_switched_first": switched_first, "expansion_first": self.gone()}

    def erase_replay(self) -> dict[str, Any]:
        self.reset()
        self.erase()
        self.load(1, EVERY)
        riders, trips = self.rows("totals", zone="z1")[0]
        return {"riders": riders, "trips": trips, **self.gone()}

    def capture(self) -> dict[str, Any]:
        self.reset()
        with pg.session() as loader:
            isolation = pg.query(loader, "SHOW transaction_isolation")[0][0]
        return {
            "isolation": isolation,
            "asha": self.record("asha"),
            "hashes": self.record("hashes"),
            "normalize": self.record("normalize"),
            "mapping": self.mapping(),
            "release": self.release(),
            "suppressed": self.suppressed(),
            "many_trips": self.many_trips(),
            "mixed_versions": self.mixed_versions(),
            "convert": self.convert(),
            "erased_then_convert": self.erased_then_convert(),
            "late_v1_loader": self.late_loader(1),
            "early_v2_loader": self.late_loader(2),
            "dual_erasure": self.dual_erasure(),
            "order": self.order(),
            "erase_replay": self.erase_replay(),
            "race": {
                "loader_first": self.loader_first(),
                "erasure_first": self.erasure_first(),
            },
            "two_loaders": self.two_loaders(),
        }


def capture(conn: psycopg.Connection[Any], drop: str = "") -> dict[str, Any]:
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(SQL.glob("*.sql"))}
    return {"sql": sql} | P22(conn, drop).capture()
