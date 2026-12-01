"""P05 windowed deduplication: one Kafka partition and PostgreSQL 16.

Run as `uv run python scripts/capture_patterns.py p05`. Needs Docker. Writes
data/patterns/p05/captured/capture.json and removes both containers. `--mutate` writes two broken
copies instead: results/batch6/mutant-p05-window.json (`<` for `<=`) and mutant-p05-replay.json
(no offset check and no readings primary key on the replay).
"""

import json
import subprocess
import sys
from datetime import datetime, timedelta
from functools import partial
from typing import Any

from sdde import kafkabox
from sdde import pgcapture as pg
from sdde import windowdedup as wd

OUT = pg.ROOT / "data" / "patterns" / "p05" / "captured" / "capture.json"
RESULTS = pg.ROOT / "results" / "batch6"
TEN = timedelta(minutes=10)
WINDOWS = {
    "none": None,
    "1": timedelta(minutes=1),
    "10": TEN,
    "20": timedelta(minutes=20),
    "forever": wd.FOREVER,
}
# event ID, sensor, measured at, temperature, received at: the claim sheet's practice rows.
RECORDS = [
    ("e1", "S1", "09:59", 3.0, "10:00"),
    ("e2", "S2", "10:00", 4.0, "10:01"),
    ("e1", "S1", "09:59", 3.0, "10:02"),
    ("e3", "S1", "10:04", 3.5, "10:05"),
    ("e2", "S2", "10:00", 4.0, "10:11"),
    ("e3", "S1", "10:04", 9.9, "10:12"),
    ("e1", "S1", "09:59", 3.0, "10:15"),
    ("e4", "S2", "10:00", 4.0, "10:16"),
]


def stamp(clock: str) -> str:
    return f"2026-11-27T{clock}:00+00:00"


def messages() -> list[tuple[str, dict[str, Any]]]:
    return [
        (
            sensor,
            {
                "event_id": event,
                "sensor_id": sensor,
                "measured_at": stamp(measured),
                "temperature": temperature,
                "received_at": stamp(received),
            },
        )
        for event, sensor, measured, temperature, received in RECORDS
    ]


def reset(conn: pg.Conn) -> None:
    pg.script(conn, wd.SQL / "001_schema.sql")


def state(conn: pg.Conn) -> dict[str, Any]:
    return {
        "outcomes": pg.query(conn, wd.Q["outcomes"]),
        "readings": [r[0] for r in pg.query(conn, wd.Q["reading_offsets"])],
        "conflicts": pg.query(conn, wd.Q["conflicts"]),
        "seen": pg.query(conn, wd.Q["seen"]),
    }


def process(**options: Any) -> subprocess.Popen[str]:
    return subprocess.Popen(
        [sys.executable, "-m", "sdde.windowdedup", json.dumps(options)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    )


def finish(child: subprocess.Popen[str]) -> dict[str, int]:
    out, _ = child.communicate(timeout=90)
    if child.returncode:
        raise RuntimeError(f"consumer process exited {child.returncode}")
    return json.loads(out.splitlines()[-1])


def restarted(conn: pg.Conn, memory: bool) -> dict[str, Any]:
    """Two processes: one stops after offset 3, a new one resumes from the stored offset."""
    reset(conn)
    first = finish(process(memory=memory, stop_after=3))
    second = finish(process(memory=memory))
    return {"starts": [first["start"], second["start"]]} | state(conn)


def crash(conn: pg.Conn) -> dict[str, Any]:
    reset(conn)
    child = process(pause_at=3)
    try:
        assert child.stdout
        if child.stdout.readline().strip() != "paused":
            raise RuntimeError("the consumer never reached the pause before commit")
        with pg.session() as other:
            seen = {
                "outcome_offsets": [r[0] for r in pg.query(other, wd.Q["outcomes"])],
                "reading_offsets": [r[0] for r in pg.query(other, wd.Q["reading_offsets"])],
                "seen_ids": [r[0] for r in pg.query(other, wd.Q["seen"])],
                "next_offset": pg.query(other, wd.Q["next_offset"])[0][0],
            }
    finally:
        child.kill()
        child.wait()
    again = finish(process())
    return {
        "killed_exit_code": child.returncode,
        "other_session": seen,
        "restart_from": again["start"],
        "final": state(conn),
    }


def replay(conn: pg.Conn, clear_seen: bool, mutate: bool) -> dict[str, Any]:
    reset(conn)
    wd.consume(conn, TEN)
    if clear_seen:
        conn.execute("DELETE FROM dedup.seen")  # as if the purge job had run
    conn.execute("UPDATE dedup.position SET next_offset = 0")
    if mutate:
        conn.execute("ALTER TABLE dedup.readings DROP CONSTRAINT readings_pkey")
    before = state(conn)
    again = wd.consume(conn, TEN, offset_check=not mutate)
    return again | {"before": before, "after": state(conn)}


def short_of_window(
    stored: tuple[datetime, str] | None,
    received: datetime,
    content_hash: str,
    window: timedelta | None,
) -> str:
    """The mutant rule: exactly the window apart no longer counts as a copy."""
    if stored is not None and window is not None and received - stored[0] >= window:
        return "accepted"
    return wd.decide(stored, received, content_hash, window)


def capture(conn: pg.Conn, log: list[list[Any]], mutant: str = "") -> dict[str, Any]:
    rule = short_of_window if mutant == "window" else wd.decide
    windows: dict[str, Any] = {}
    for name, window in WINDOWS.items():
        reset(conn)
        wd.consume(conn, window, rule=rule)
        windows[name] = state(conn)
    return {
        "kafka": kafkabox.versions(),
        "producer_config": kafkabox.PRODUCER,
        "sql": {p.name: p.read_text(encoding="utf-8") for p in sorted(wd.SQL.glob("*.sql"))},
        "log": log,
        "windows": windows,
        "memory_restart": restarted(conn, memory=True),
        "table_restart": restarted(conn, memory=False),
        "crash": crash(conn),
        "replay": {
            "seen_kept": replay(conn, clear_seen=False, mutate=False),
            "seen_cleared": replay(conn, clear_seen=True, mutate=mutant == "replay"),
        },
        "estimate": wd.estimate(),
    }


def main(mutate: bool = False) -> int:
    targets = (
        {m: RESULTS / f"mutant-p05-{m}.json" for m in ("window", "replay")} if mutate else {"": OUT}
    )
    with kafkabox.broker():
        kafkabox.new_topic(wd.TOPIC, 1)
        # One send per record, in order: the sensors send these one at a time.
        for message in messages():
            kafkabox.send(wd.TOPIC, [message])
        log = [[offset, key, value] for _, offset, key, value in kafkabox.read(wd.TOPIC)]
        return max(
            pg.server(partial(capture, log=log, mutant=mutant), out)
            for mutant, out in targets.items()
        )
