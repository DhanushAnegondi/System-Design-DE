"""Shared by the P27 and P28 captures: printed cards sent as the file holds them, one guard removed
per mutation run, and two sessions where the second one's wait is read from pg_locks."""

import json
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import suppress
from datetime import timedelta
from pathlib import Path
from typing import Any, LiteralString, cast

import psycopg

from sdde import pgcapture as pg


def main(
    capture: Callable[..., dict[str, Any]],
    topic: str,
    guards: tuple[str, ...],
    mutate: bool,
    batch: str = "batch15",
) -> int:
    """The real run, or every mutant in one container (reset() drops the schema each time)."""
    if not mutate:
        return pg.server(
            capture, pg.ROOT / "data" / "patterns" / topic / "captured" / "capture.json"
        )
    results = pg.ROOT / "results" / batch

    def every(conn: pg.Conn) -> dict[str, Any]:
        # throwaway server: skipping fsync makes the many schema resets quick, locks are unchanged
        conn.execute("ALTER SYSTEM SET fsync = off")
        conn.execute("SELECT pg_reload_conf()")
        version = pg.query(conn, "SHOW server_version")[0][0]
        for guard in guards:
            out = {"server_version": version} | capture(conn, drop=guard)
            path = results / f"mutant-{topic}-{guard}.json"
            path.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8", newline="\n")
            print(f"wrote {path.name}", flush=True)
        return {"guards": list(guards)}

    return pg.server(every, results / f"mutant-{topic}-guards.json")


def plain(value: Any) -> Any:
    return str(value) if isinstance(value, timedelta) else pg.plain(value)


class Cards:
    def __init__(
        self,
        admin: pg.Conn,
        folder: Path,
        mutations: dict[str, list[tuple[str, str, str]]],
        drop: str = "",
    ) -> None:
        self.admin, self.folder, self.drop = admin, folder, drop
        self.cards = pg.steps(folder / "cards.sql")
        for card, old, new in mutations.get(drop, []):
            assert self.cards[card].count(old) == 1, (drop, card, old)
            self.cards[card] = self.cards[card].replace(old, new)
        self.ran: dict[str, dict[str, Any]] = {}

    def send(self, sql: str, conn: pg.Conn | None = None) -> dict[str, Any]:
        """One send, as a SQL client would run it: every result set, or the SQLSTATE."""
        conn = conn or self.admin
        try:
            cur = conn.execute(cast("LiteralString", sql))
            results: list[Any] = []
            while True:
                if cur.description:
                    results.append([[plain(v) for v in r] for r in cur.fetchall()])
                if not cur.nextset():
                    return {"results": results}
        except psycopg.Error as exc:
            conn.rollback()
            return {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}

    def ok(self, sql: str, conn: pg.Conn | None = None) -> list[Any]:
        """A send that must succeed: a broken statement stops the capture, mutated or not."""
        out = self.send(sql, conn)
        assert "results" in out, (sql, out)
        return out["results"]

    def card(self, name: str, conn: pg.Conn | None = None) -> dict[str, Any]:
        out = self.send(self.cards[name], conn)
        self.ran[name] = {"sql": self.cards[name]} | out
        return out

    def split(self, name: str, after: str) -> tuple[str, str]:
        """The card cut just after `after`, to pause a session part way through it."""
        head, sep, tail = self.cards[name].partition(after)
        assert sep, (name, after)
        return head + sep, tail

    def rows(self, sql: str, conn: pg.Conn | None = None) -> list[list[Any]]:
        return pg.query(conn or self.admin, sql)

    def one(self, sql: str, conn: pg.Conn | None = None) -> Any:
        return self.rows(sql, conn)[0][0]

    def blocked(self, conn: pg.Conn, done: Future[Any]) -> str:
        """The lock type `conn` waits for, or "finished" when it never waited."""
        sql = f"SELECT locktype FROM pg_locks WHERE pid = {conn.info.backend_pid} AND NOT granted"
        with suppress(RuntimeError):
            return pg.wait_until(lambda: self.rows(sql), done)[0][0]
        return "finished"

    def waits_on(self, conn: pg.Conn, done: Future[Any]) -> str:
        """Like `blocked`, naming the advisory lock's first key, so two locks can be told apart."""
        kind = self.blocked(conn, done)
        if kind != "advisory":
            return kind
        sql = f"SELECT classid::int FROM pg_locks WHERE pid = {conn.info.backend_pid}"
        return f"advisory:{self.one(sql + ' AND NOT granted')}"

    def kill(self, conn: pg.Conn) -> None:
        """A crash: the server ends the session, so its open transaction is lost."""
        assert self.one(f"SELECT pg_terminate_backend({conn.info.backend_pid}, 5000)")
        conn.close()

    def duel(self, head: str, second: str, tail: str = "COMMIT") -> tuple[str, dict[str, Any]]:
        """Session A sends `head` and holds; B sends `second`; A sends `tail`."""
        with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
            self.ok(head, a)
            done = pool.submit(self.send, second, b)
            waiting = self.blocked(b, done)
            self.ok(tail, a)
            return waiting, done.result(timeout=30)
