"""P15 sessionization: the batch SQL on PostgreSQL 16, and the labelled simulation of the rules.

`uv run python scripts/capture_patterns.py p15`. Needs Docker; removes the container. Writes
data/patterns/p15/captured/capture.json. `--mutate` skips the delete step in both and writes
results/batch11/mutant-p15.json. Input: the fixed events of content/claims/p15.md.
"""

import sys
from functools import partial
from typing import Any

from sdde import pgcapture as pg
from sdde import sessions as s

OUT = pg.ROOT / "data" / "patterns" / "p15" / "captured" / "capture.json"
DAY = "2026-11-27"
BOUNDARY = ">= interval '10 minutes'"

Batch = list[s.Delivery]


def stamp(at: str) -> str:
    return f"{DAY} {at}:00+00"


class Database:
    """The batch SQL, with the same calls as the simulation."""

    def __init__(self, conn: pg.Conn, mutate: bool) -> None:
        self.conn, self.mutate = conn, mutate
        self.fresh()

    def fresh(self) -> None:
        pg.script(self.conn, s.SQL / "001_schema.sql")

    def run(
        self,
        batch: Batch | None = None,
        erase: str | None = None,
        mode: str = "replace",
        more_than: bool = False,
        fail: bool = False,
    ) -> list[list[Any]]:
        """Stage the deliveries, then one run in one transaction. Returns the deleted sessions."""
        for event_id, rider, at in batch or []:
            row = {"event_id": event_id, "rider_id": rider, "event_at": stamp(at)}
            pg.query(self.conn, s.Q["deliver"], row)
        insert = s.Q["insert_sessions"]
        if more_than:
            assert BOUNDARY in insert
            insert = insert.replace(BOUNDARY, "> interval '10 minutes'")
        # The mutation: the delete is left out, so an upsert has to absorb the clash.
        if mode == "upsert_only" or (self.mutate and mode == "replace"):
            insert = f"{insert}\n{s.Q['upsert_only']}"
        deleted: list[list[Any]] = []
        with self.conn.transaction():
            for step in ("batch_table", "take_batch", "changed_table"):
                pg.query(self.conn, s.Q[step])
            if erase:
                pg.query(self.conn, s.Q["erase_event"], {"event_id": erase})
            else:
                pg.query(self.conn, s.Q["add_events"])
                pg.query(self.conn, s.Q["hold_conflicts"])
            pg.query(self.conn, s.Q["new_only_windows" if mode == "new_only" else "windows"])
            if mode == "replace" and not self.mutate:
                deleted = pg.query(self.conn, s.Q["delete_sessions"])
            if fail:
                raise pg.Crash
            pg.query(self.conn, insert)
        return sorted(deleted)

    def rows(self) -> list[s.Row]:
        return pg.query(self.conn, s.Q["session_rows"])

    def held(self) -> list[list[Any]]:
        return pg.query(self.conn, s.Q["held_rows"])

    def count(self, rider: str) -> int:
        return pg.query(self.conn, s.Q["event_count"], {"rider_id": rider})[0][0]


class Memory:
    """The simulation."""

    def __init__(self, mutate: bool) -> None:
        self.mutate = mutate
        self.fresh()

    def fresh(self) -> None:
        self.store = s.Store()

    def run(
        self,
        batch: Batch | None = None,
        erase: str | None = None,
        mode: str = "replace",
        more_than: bool = False,
        fail: bool = False,
    ) -> list[list[str]]:
        def crash() -> None:
            if fail:
                raise pg.Crash

        if self.mutate and mode == "replace":
            mode = "upsert_only"
        return s.run(self.store, batch, erase, mode, more_than, before_insert=crash)

    def rows(self) -> list[s.Row]:
        return self.store.rows()

    def held(self) -> list[list[str]]:
        return [list(row) for row in sorted(self.store.held)]

    def count(self, rider: str) -> int:
        return self.store.count(rider)


def scenarios(db: Database | Memory) -> dict[str, Any]:
    """S1 to S9 of the claim sheet, the repeats inside one batch, and the practice."""

    def start(*batches: Batch) -> None:
        db.fresh()
        for batch in batches:
            db.run(batch)

    def state() -> dict[str, Any]:
        return {"sessions": db.rows(), "held": db.held()}

    late = [s.E5]
    out: dict[str, Any] = {}
    start(s.BATCH_1)
    out["s1"] = state()
    db.run(late)
    out["s2"] = state()
    start(s.BATCH_1)
    db.run(late, mode="upsert_only")
    out["s3"] = state() | {"u1_events_stored": db.count("u1")}
    start(s.BATCH_1)
    db.run(late, mode="new_only")
    out["s4"] = state()
    start(s.BATCH_1, late, late)
    twice = db.rows()
    db.run(late + late)
    out["s5"] = {"batch_two_twice": twice, "e5_delivered_again": db.rows()}
    db.run([s.E5_OTHER_TIME])
    db.run([s.E5_OTHER_TIME])
    out["s6"] = state()
    start(s.BATCH_1, late)
    db.run(erase="e5")
    out["s7"] = state()
    start(s.BATCH_1)
    pg.crashes(partial(db.run, late, fail=True))
    after = {
        "sessions_after_failure": db.rows(),
        "events_after_failure": db.count("u1") + db.count("u2"),
    }
    # The failed run's delivery is still waiting in the database; the simulation is given it again.
    db.run(late if isinstance(db, Memory) else [])
    out["s8"] = after | {"sessions_after_rerun": db.rows()}
    u2 = [d for d in s.BATCH_1 if d[1] == "u2"]
    start(u2)
    ours = db.rows()
    db.fresh()
    db.run(u2, more_than=True)
    out["s9"] = {"ten_or_more_starts_new": ours, "more_than_ten_starts_new": db.rows()}
    start(s.REPEATS)
    out["repeats_in_one_batch"] = state()
    first, second, third = s.PRACTICE
    start(first)
    practice: dict[str, Any] = {"batch_1": db.rows()}
    db.run(second)
    practice["batch_2"] = db.rows()
    practice["batch_3_deleted"] = db.run(third)
    practice["batch_3"] = db.rows()
    db.run(erase=third[0][0])
    out["practice"] = practice | {"erased": db.rows()}
    return out


def capture(conn: pg.Conn, mutate: bool) -> dict[str, Any]:
    conn.execute("SET timezone = 'UTC'")
    db = Database(conn, mutate)
    found = scenarios(db)
    db.fresh()
    db.run(s.BATCH_1)
    db.run([s.E5])
    simulation = {"captured": False} | scenarios(Memory(mutate))
    return (
        {"sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(s.SQL.glob("*.sql"))}}
        | found
        | {"three_steps": pg.query(conn, s.Q["three_steps"])}
        | {"simulation": simulation | {"heartbeat": s.heartbeat(), "estimate": s.estimate()}}
    )


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch11" / "mutant-p15.json" if mutate else OUT
    return pg.server(partial(capture, mutate=mutate), out)


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
