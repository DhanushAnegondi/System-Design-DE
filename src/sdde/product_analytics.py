"""G19 product analytics model: a seeded music-streaming app, modeled and measured on DuckDB.

The seed is ours (content/claims/g19.md). `generate` writes what the app, billing and the catalogue
send; `run` loads it into an in-process DuckDB, builds the model with sql/product-analytics-model/
model.sql and answers the metric questions with metrics.sql, each the right way and the wrong way.

The app: 1,000 listeners in Los Angeles, London and Kolkata, from 1 October to 30 November 2026.
A play sends `play_start`, then `play_progress` once 30 seconds have been heard, then `play_end`
with the time heard. Some sessions are offline and reach the server days later; some events are
sent twice; some start events never arrive; some plan changes reach the warehouse days after they
took effect. Six tracks are sold to another label on 16 November. Each source sets `updated_at`
when it writes a row, and billing gives each plan change a `change_id`.
"""

import math
import random
import re
from collections import Counter, defaultdict
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from importlib import import_module
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import duckdb

pa: Any = import_module("pyarrow")  # pyarrow ships no type stubs

SQL = Path(__file__).resolve().parents[2] / "sql" / "product-analytics-model"
SEED = 20261215
USERS = 1_000
FIRST, LAST = date(2026, 10, 1), date(2026, 11, 30)
# Home zone of a listener and the country it stands for, with the share of listeners there.
ZONES = (("America/Los_Angeles", 0.40), ("Europe/London", 0.35), ("Asia/Kolkata", 0.25))
DEVICES = ("phone", "desktop", "speaker", "web")
TRACKS, ARTISTS, ALBUMS = 300, 120, 80
STREAM_MS = 30_000  # the business rule: a play counts as a stream once 30 seconds are heard
OFFLINE = 0.08  # share of sessions played offline and synced later
REPEAT = 0.015  # share of events the client sends twice
LATE_PLAN = 0.5  # share of plan changes that arrive 1 to 5 days late (a partner's daily file)
LOST_START = (
    0.004  # share of play_start events that never arrive (drawn apart, so the rest is unchanged)
)
SALE = datetime(2026, 11, 16, tzinfo=UTC)  # six tracks move to another label from this instant
# Rows that reach the warehouse before the first build: the catalogue is there from the start.
START = datetime(2026, 1, 1, tzinfo=UTC)
# Local start (hour, minutes of spread) of a day's sessions: morning, midday, evening, night.
SLOTS = ((7, 120), (12, 120), (18, 180), (22, 100))

Row = dict[str, Any]


def at_local(day: date, minute: float, zone: str) -> datetime:
    """A local wall-clock time on `day` (minute may pass midnight) as a UTC instant."""
    local = datetime(day.year, day.month, day.day, tzinfo=ZoneInfo(zone)) + timedelta(
        minutes=minute
    )
    # Wall-clock arithmetic: rebuild from the naive local time so a DST change is applied.
    naive = local.replace(tzinfo=None, microsecond=0)
    return naive.replace(tzinfo=ZoneInfo(zone)).astimezone(UTC)


def _pick(rng: random.Random, n: int) -> int:
    return min(n - 1, int(rng.random() * n))


def generate(seed: int = SEED) -> dict[str, list[Row]]:
    """What the sources send, as rows. Only rng.random() is used, so a rerun gives the same rows."""
    rng = random.Random(seed)
    tracks: list[Row] = []
    credits: list[Row] = []
    for n in range(1, TRACKS + 1):
        track = f"t{n:03d}"
        album = f"al{_pick(rng, ALBUMS) + 1:02d}"
        genre = ("pop", "rock", "hip-hop", "electronic", "indie")[_pick(rng, 5)]
        seconds = 150 + _pick(rng, 151)
        # Each album belongs to one of 20 labels; the label owns the recording's royalties.
        label = f"lb{(int(album[2:]) - 1) % 20 + 1:02d}"
        tracks.append(
            {
                "track_id": track,
                "album_id": album,
                "genre": genre,
                "label_id": label,
                "seconds": seconds,
            }
        )
        r = rng.random()
        artists = 3 if r < 0.04 else 2 if r < 0.20 else 1
        chosen: list[str] = []
        while len(chosen) < artists:
            artist = f"ar{_pick(rng, ARTISTS) + 1:03d}"
            if artist not in chosen:
                chosen.append(artist)
        weights = {1: ("1.00",), 2: ("0.50", "0.50"), 3: ("0.50", "0.25", "0.25")}[artists]
        for i, (artist, weight) in enumerate(zip(chosen, weights, strict=True)):
            role = "primary" if i == 0 else "featured"
            credits.append(
                {
                    "track_id": track,
                    "artist_id": artist,
                    "role": role,
                    "weight": weight,
                    "updated_at": START,
                }
            )
    track_versions: list[Row] = [
        {
            "track_id": t["track_id"],
            "album_id": t["album_id"],
            "genre": t["genre"],
            "label_id": t["label_id"],
            "valid_from": datetime(2020, 1, 1, tzinfo=UTC),
            "updated_at": START,
        }
        for t in tracks
    ]
    # A label sells six popular tracks to another: plays before the sale stay with the old label.
    for t in tracks[2:8]:
        track_versions.append(
            {
                "track_id": t["track_id"],
                "album_id": t["album_id"],
                "genre": t["genre"],
                "label_id": "lb21",
                "valid_from": SALE,
                "updated_at": START,
            }
        )

    seconds = {t["track_id"]: t["seconds"] for t in tracks}
    accounts: list[Row] = []
    plan_changes: list[Row] = []
    events: list[Row] = []
    counter = {"event": 0, "play": 0}

    def event(kind: str, user: str, device: str, zone: str, at: datetime, **more: Any) -> Row:
        counter["event"] += 1
        row = {
            "event_id": f"e{counter['event']:07d}",
            "event_type": kind,
            "user_id": user,
            "device_id": device,
            "play_id": None,
            "track_id": None,
            "source": None,
            "ms_played": None,
            "end_reason": None,
            "tz": zone,
            "event_at": at,
            "received_at": at,
        }
        row.update(more)
        return row

    for n in range(1, USERS + 1):
        user = f"u{n:04d}"
        r = rng.random()
        zone = next(z for z, cut in zip(ZONES, (0.40, 0.75, 1.01), strict=True) if r < cut)[0]
        existing = rng.random() < 0.6
        if existing:
            signup_day = date(2025, 1, 1) + timedelta(days=_pick(rng, 600))
            plan = "premium" if rng.random() < 0.3 else "free"
            # One existing listener in five has gone quiet: a play every few months at most.
            engaged = 0.01 if rng.random() < 0.2 else 0.12 + 0.5 * rng.random()
        else:
            signup_day = FIRST + timedelta(days=_pick(rng, (LAST - FIRST).days + 1))
            plan = "free"
            engaged = 0.25 + 0.6 * rng.random()
        # Signup between 06:00 and 07:00 local, before the day's first session can start.
        signup_at = at_local(signup_day, 6 * 60 + _pick(rng, 60), zone)
        accounts.append(
            {
                "user_id": user,
                "signup_at": signup_at,
                "home_tz": zone,
                "first_plan": plan,
                "updated_at": signup_at,
            }
        )
        devices = [f"d{n:04d}{DEVICES[_pick(rng, 4)][0]}"]
        if rng.random() < 0.4:
            devices.append(f"d{n:04d}{DEVICES[_pick(rng, 4)][0]}x")

        # One plan change at most in the two months: an upgrade, or a cancel for a premium listener.
        change: Row | None = None
        if rng.random() < (0.08 if plan == "premium" else 0.2):
            start = max(FIRST, signup_day)
            day = start + timedelta(days=_pick(rng, (LAST - start).days + 1))
            effective = at_local(day, 7 * 60 + _pick(rng, 900), zone)
            late = rng.random() < LATE_PLAN
            delay = (
                timedelta(minutes=1440 + _pick(rng, 4 * 1440)) if late else timedelta(seconds=40)
            )
            change = {
                "change_id": f"c{n:04d}",
                "user_id": user,
                "plan": "free" if plan == "premium" else "premium",
                "effective_at": effective,
                "received_at": effective + delay,
                "updated_at": effective + delay,  # billing writes the change when it gets it
            }
            plan_changes.append(change)

        def premium_at(at: datetime, plan: str = plan, change: Row | None = change) -> bool:
            moved = change is not None and at >= change["effective_at"]
            return (plan == "premium") != moved

        day = max(FIRST, signup_day)
        while day <= LAST:
            age = (day - signup_day).days
            chance = engaged if existing else 0.05 + engaged * math.exp(-age / 5)
            if day == signup_day or rng.random() < chance:
                sessions = 1 + (rng.random() < 0.35) + (rng.random() < 0.12)
                slots = [0, 1, 2, 3]
                for _ in range(sessions):
                    slot = slots.pop(_pick(rng, len(slots)))
                    hour, spread = SLOTS[slot]
                    events += _session(
                        rng,
                        counter,
                        event,
                        seconds,
                        premium_at,
                        user,
                        zone,
                        devices,
                        day,
                        hour,
                        spread,
                    )
            day += timedelta(days=1)
    # The app loses a few start events for good; a separate draw keeps every other row as it was.
    lost = random.Random(seed + 1)
    starts = dict.fromkeys(e["event_id"] for e in events if e["event_type"] == "play_start")
    gone = {event_id for event_id in starts if lost.random() < LOST_START}
    events = [e for e in events if e["event_id"] not in gone]
    return {
        "accounts": accounts,
        "plan_changes": plan_changes,
        "track_versions": track_versions,
        "credits": credits,
        "events": events,
        "tracks": tracks,
    }


def _session(
    rng: random.Random,
    counter: dict[str, int],
    event: Any,
    seconds: dict[str, int],
    premium_at: Callable[[datetime], bool],
    user: str,
    zone: str,
    devices: list[str],
    day: date,
    hour: int,
    spread: int,
) -> list[Row]:
    out: list[Row] = []
    device = devices[_pick(rng, len(devices))]
    offline = rng.random() < OFFLINE
    at = at_local(day, hour * 60 + rng.random() * spread, zone)
    searched = rng.random() < 0.25
    if searched:
        out.append(event("search", user, device, zone, at))
        at += timedelta(seconds=5 + _pick(rng, 15))
        searched = rng.random() < 0.7  # three searches in ten lead to a play of a result
    plays = 1 + int(rng.random() * rng.random() * 12)
    for i in range(plays):
        counter["play"] += 1
        play = f"p{counter['play']:06d}"
        track = f"t{int(TRACKS * rng.random() ** 2.2) + 1:03d}"
        length = seconds[track]
        source = "search" if searched and i == 0 else ("playlist", "album", "radio")[_pick(rng, 3)]
        # Premium listeners skip less in this seed, so a wrong plan shows in the skip rate.
        early = 0.18 if premium_at(at) else 0.28
        r = rng.random()
        if r < early:
            heard, reason = 2 + _pick(rng, 28), "skip"  # skipped before 30 seconds
        elif r < early + 0.05:
            heard, reason = 30 + _pick(rng, length - 30), "skip"
        elif r < 0.96:
            heard, reason = length, "done"
        else:
            heard, reason = 5 + _pick(rng, length - 5), None  # the app was closed: no end event
        common = {"play_id": play, "track_id": track, "source": source}
        out.append(event("play_start", user, device, zone, at, **common))
        if heard >= 30:
            progress = at + timedelta(seconds=30)
            out.append(
                event("play_progress", user, device, zone, progress, ms_played=30_000, **common)
            )
            if rng.random() < (0.25 if source == "search" else 0.05):
                added = at + timedelta(seconds=31)
                out.append(event("playlist_add", user, device, zone, added, **common))
        if reason is not None:
            end = at + timedelta(seconds=heard)
            out.append(
                event(
                    "play_end",
                    user,
                    device,
                    zone,
                    end,
                    ms_played=heard * 1000,
                    end_reason=reason,
                    **common,
                )
            )
        at += timedelta(seconds=heard + 1)
    # Arrival: online events reach the server in seconds; an offline session when the phone
    # reconnects, half a day to six days after it ended.
    synced = at + timedelta(minutes=720 + _pick(rng, 7920))
    repeats: list[Row] = []
    for row in out:
        row["received_at"] = synced if offline else row["event_at"] + timedelta(seconds=2)
        if rng.random() < REPEAT:  # the client did not see the reply and sent it again
            repeats.append({**row, "received_at": row["received_at"] + timedelta(seconds=90)})
    return out + repeats


def steps(name: str) -> dict[str, str]:
    """The statements of a SQL file by step name, as the file holds them."""
    text = (SQL / f"{name}.sql").read_text("utf-8")
    parts = re.split(r"^-- step: (\w+)\n", text, flags=re.M)[1:]
    return {parts[i]: parts[i + 1].strip() for i in range(0, len(parts), 2)}


def _table(rows: list[Row], columns: dict[str, Any]) -> Any:
    return pa.table({c: pa.array([r[c] for r in rows], kind) for c, kind in columns.items()})


def load(
    con: duckdb.DuckDBPyConnection,
    data: dict[str, list[Row]],
    load_id: int = 1,
    loaded_at: datetime = datetime(2026, 12, 31, tzinfo=UTC),
) -> None:
    """One warehouse load: the rows get the load's id, and `loads` gets its row once they are in."""
    text, ts = pa.string(), pa.timestamp("us", tz="UTC")
    shapes: dict[str, dict[str, Any]] = {
        "accounts": {
            "user_id": text,
            "signup_at": ts,
            "home_tz": text,
            "first_plan": text,
            "updated_at": ts,
        },
        "plan_changes": {
            "change_id": text,
            "user_id": text,
            "plan": text,
            "effective_at": ts,
            "received_at": ts,
            "updated_at": ts,
        },
        "track_versions": {
            "track_id": text,
            "album_id": text,
            "genre": text,
            "label_id": text,
            "valid_from": ts,
            "updated_at": ts,
        },
        "credits": {
            "track_id": text,
            "artist_id": text,
            "role": text,
            "weight": text,
            "updated_at": ts,
        },
        "events": {
            "event_id": text,
            "event_type": text,
            "user_id": text,
            "device_id": text,
            "play_id": text,
            "track_id": text,
            "source": text,
            "ms_played": pa.int32(),
            "end_reason": text,
            "tz": text,
            "event_at": ts,
            "received_at": ts,
        },
    }
    for name, columns in shapes.items():
        if not data.get(name):
            continue
        con.register(f"src_{name}", _table(data[name], columns))
        con.execute(f"insert into {name} select *, ? from src_{name}", [load_id])
        con.unregister(f"src_{name}")
    con.execute("insert into loads values (?, ?)", [load_id, loaded_at])


BUILD = (
    "batch",
    "dim_user",
    "dim_track",
    "credit",
    "touched",
    "events_clean",
    "play",
    "fact_play",
    "sessions",
    "user_day",
    "done",
)
# The tempting variants of rebuild.sql, by name: the steps each one replaces ("" leaves a step out).
VARIANTS = {
    "renumber": {"dim_user": "dim_user_renumbered", "dim_track": "dim_track_renumbered"},
    "repeated": {"dim_user": "dim_user_repeated", "credit": "credit_repeated"},
    "stamp": {"touched": "touched_by_stamp"},
    "events_only": {"touched": "touched_by_events"},
    "high_water": {"batch": "batch_by_high_water", "done": ""},
    "horizon": {"purge": "purge_unannounced"},
}


def fresh() -> duckdb.DuckDBPyConnection:
    """An empty database with the source tables and the build's own state."""
    con = duckdb.connect()
    con.execute("set TimeZone = 'UTC'")
    con.execute(steps("model")["schema"])
    return con


def swaps(*names: str) -> dict[str, str]:
    """The statements that replace model steps for the named variants."""
    rebuild = steps("rebuild")
    return {
        step: rebuild[alt] if alt else "" for name in names for step, alt in VARIANTS[name].items()
    }


def build_batch(
    con: duckdb.DuckDBPyConnection,
    stream_ms: int = STREAM_MS,
    swap: dict[str, str] | None = None,
    until: str | None = None,
) -> None:
    """One build of model.sql over the loads not yet built; `until` ends it after that step."""
    model = steps("model")
    for name in BUILD:
        sql = (swap or {}).get(name, model[name])
        if sql:
            con.execute(sql.replace("30000", str(stream_ms)))
        if name == until:
            return


def build(
    data: dict[str, list[Row]],
    stream_ms: int = STREAM_MS,
    swap: dict[str, str] | None = None,
) -> duckdb.DuckDBPyConnection:
    """A fresh database with the sources loaded at once and the model built in one batch."""
    con = fresh()
    load(con, data)
    build_batch(con, stream_ms, swap)
    con.execute(steps("model")["dim_user_by_arrival"])
    return con


# The daily build runs at 12:00 UTC. The first one is on 2 October.
FIRST_BUILD = datetime(2026, 10, 2, 12, tzinfo=UTC)
# The two builds compared for key stability.
KEY_BUILDS = (datetime(2026, 11, 10, 12, tzinfo=UTC), datetime(2026, 11, 11, 12, tzinfo=UTC))
# The build whose events are held back, as if the collector were late: it sees only billing's file.
OUTAGE = datetime(2026, 11, 6, 12, tzinfo=UTC)
# Faults of the load process in the hostile run: the build whose events' load, given the lower id,
# commits after the build; and the build that dies after its dimension steps and is rerun.
OUT_OF_ORDER = datetime(2026, 10, 14, 12, tzinfo=UTC)
CRASH = datetime(2026, 10, 24, 12, tzinfo=UTC)


class Arrivals:
    """Source rows in the order they reach the warehouse: at the source's time, or at `load_at`."""

    WHEN = {
        "accounts": "signup_at",
        "plan_changes": "received_at",
        "events": "received_at",
        "track_versions": None,
        "credits": None,
    }

    def __init__(self, data: dict[str, list[Row]]) -> None:
        self.rows = {n: sorted(data[n], key=lambda r, n=n: self.when(n, r)) for n in self.WHEN}
        self.done = dict.fromkeys(self.WHEN, 0)

    def when(self, name: str, row: Row) -> datetime:
        column = self.WHEN[name]
        return row.get("load_at") or (row[column] if column else START)

    def until(self, at: datetime, names: tuple[str, ...] = tuple(WHEN)) -> dict[str, list[Row]]:
        """The rows of `names` that reach the warehouse by `at` and were not handed out before."""
        out: dict[str, list[Row]] = {}
        for name in names:
            rows, start = self.rows[name], self.done[name]
            end = start
            while end < len(rows) and self.when(name, rows[end]) <= at:
                end += 1
            out[name], self.done[name] = rows[start:end], end
        return out


def daily(
    data: dict[str, list[Row]],
    swap: dict[str, str] | None = None,
    stop: datetime | None = None,
    hold: bool = True,
    faults: bool = False,
) -> dict[str, Any]:
    """Every daily build from 2 October until the last row is in, with the checks after each.

    Before each build the rows that reached the warehouse since the last one are loaded as one load.
    With `hold`, on 6 November the events are held back for one build, as if the collector were
    late: that build sees only billing's file. With `faults`, on 14 October the events' load takes
    the lower id but commits after the build, and on 24 October the build dies after its dimension
    steps and is rerun. `swap` puts in the tempting steps of rebuild.sql; `stop` ends the run after
    that build. The result keeps the database open under "con".
    """
    rebuild = steps("rebuild")
    con = fresh()
    con.execute("set threads = 1")  # many small statements: one thread is faster
    arrivals = Arrivals(data)
    last = max(arrivals.when(n, r) for n in Arrivals.WHEN for r in data[n])
    at, load_id = FIRST_BUILD, 0
    checks: list[Row] = []
    keys: list[dict[int, tuple[str, str]]] = []
    billing_only: Row = {}

    def check() -> Row:
        row = _one(con, rebuild["check"])
        con.execute(rebuild["checked"])
        return row

    while at - timedelta(days=1) < last and (stop is None or at <= stop):
        if hold and at == OUTAGE:
            load_id += 1
            load(con, arrivals.until(at, ("accounts", "plan_changes")), load_id, at)
            build_batch(con, swap=swap)
            billing_only = check()
        rows = arrivals.until(at)
        if faults and at == OUT_OF_ORDER:
            # Two loaders take ids from one sequence; the events' load, the lower id, commits last.
            late = {"events": rows.pop("events")}
            load(con, rows, load_id + 2, at)
            build_batch(con, swap=swap)
            checks.append({"at": at, **check()})
            load(con, late, load_id + 1, at + timedelta(hours=1))
            load_id += 2
        else:
            load_id += 1
            load(con, rows, load_id, at)
            if faults and at == CRASH:
                build_batch(con, swap=swap, until="credit")  # the job dies here and is rerun
            build_batch(con, swap=swap)
            checks.append({"at": at, **check()})
        if at in KEY_BUILDS:
            keys.append(
                {
                    r["user_key"]: (r["user_id"], r["valid_from"])
                    for r in query(con, rebuild["keys"])
                }
            )
        at += timedelta(days=1)
    moved: Row = {}
    if len(keys) == 2:
        before, after = keys
        shared = before.keys() & after.keys()
        moved = {
            "keys": len(before),
            "changed": sum(before[k] != after[k] for k in shared),
            "other_listener": sum(before[k][0] != after[k][0] for k in shared),
        }
    return {
        "builds": len(checks),
        "checks": checks,
        "billing_only": billing_only,
        "keys": moved,
        "rows": query(con, rebuild["snapshot"]),
        "user_days": query(con, "select * from fact_user_day order by user_id, local_date"),
        "con": con,
    }


# The delayed, late and resent loads: each change billing sent is sent again a day later; every
# event and plan change reaches the warehouse 60 minutes after its stamp; one listener's account is
# loaded on 15 November; the 16 November label sale is entered on 30 November; the account and
# credit files are each sent twice; u0032's upgrade is corrected to start 3 days later, and then
# billing's old file with the first time is sent again. `daily` adds the load faults.
DELAY = timedelta(minutes=60)
LATE_ACCOUNT = ("u0561", datetime(2026, 11, 15, 11, tzinfo=UTC))
LATE_SALE = datetime(2026, 11, 30, 11, tzinfo=UTC)
RESENT = "u0032"  # the listener whose resent and corrected upgrade the page follows
CORRECTED = (timedelta(days=3), datetime(2026, 11, 9, 9, tzinfo=UTC))  # moved by, written at
REPLAYED = datetime(2026, 11, 12, 11, tzinfo=UTC)  # the old file loaded again
CREDITS_RESENT = datetime(2026, 11, 20, 11, tzinfo=UTC)


def hostile(data: dict[str, list[Row]], delay_only: bool = False) -> dict[str, list[Row]]:
    """The seed's rows with delayed loads and, unless `delay_only`, the late and resent ones."""
    changes = [{**c, "load_at": c["received_at"] + DELAY} for c in data["plan_changes"]]
    events = [{**e, "load_at": e["received_at"] + DELAY} for e in data["events"]]
    if delay_only:
        return {**data, "plan_changes": changes, "events": events}
    resent = [
        {**c, "load_at": c["received_at"] + timedelta(days=1) + DELAY} for c in data["plan_changes"]
    ]
    first = next(c for c in data["plan_changes"] if c["user_id"] == RESENT)
    moved, written = CORRECTED
    corrected = {
        **first,
        "effective_at": first["effective_at"] + moved,
        "updated_at": written,
        "load_at": written + DELAY,
    }
    replayed = {**first, "load_at": REPLAYED}
    accounts = [
        {**a, "load_at": LATE_ACCOUNT[1]} if a["user_id"] == LATE_ACCOUNT[0] else a
        for a in data["accounts"]
    ]
    return {
        **data,
        "accounts": accounts
        + [
            {**a, "load_at": a.get("load_at", a["signup_at"]) + timedelta(days=1)} for a in accounts
        ],
        "plan_changes": [*changes, *resent, corrected, replayed],
        "track_versions": [
            {**t, "load_at": LATE_SALE, "updated_at": LATE_SALE} if t["valid_from"] == SALE else t
            for t in data["track_versions"]
        ],
        "credits": data["credits"] + [{**c, "load_at": CREDITS_RESENT} for c in data["credits"]],
        "events": events,
    }


def query(con: duckdb.DuckDBPyConnection, sql: str, params: list[Any] | None = None) -> list[Row]:
    cursor = con.execute(sql, params or [])
    names = [d[0] for d in cursor.description or []]
    return [dict(zip(names, (_plain(v) for v in row), strict=True)) for row in cursor.fetchall()]


def _plain(value: Any) -> Any:
    if isinstance(value, datetime):
        # A local wall-clock time has no zone and stays as written; an instant is shown in UTC.
        return value.isoformat() if value.tzinfo is None else value.astimezone(UTC).isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, timedelta):
        return value.total_seconds()
    if hasattr(value, "as_integer_ratio") and not isinstance(value, int | float):
        return float(value)  # Decimal
    return value


def differ(a: list[Row], b: list[Row], key: tuple[str, ...]) -> int:
    """Keys (a play, a listener-day) whose row is missing from one list or not the same in both,
    by meaning: key numbers are resolved to versions first. A changed row counts once."""

    def by_key(rows: list[Row]) -> dict[tuple[Any, ...], Counter[tuple[Any, ...]]]:
        out: defaultdict[tuple[Any, ...], Counter[tuple[Any, ...]]] = defaultdict(Counter)
        for r in rows:  # a key's rows as a multiset: a doubled row differs too
            out[tuple(r[k] for k in key)][tuple(sorted(r.items()))] += 1
        return out

    left, right = by_key(a), by_key(b)
    return sum(left.get(k) != right.get(k) for k in left.keys() | right.keys())


PLAY, USER_DAY = ("play_id",), ("user_id", "local_date")


def pct(part: int, whole: int) -> float:
    """A share in percent, to one decimal, as the page prints it."""
    return round(100 * part / whole, 1)


def _one(con: duckdb.DuckDBPyConnection, sql: str, params: list[Any] | None = None) -> Row:
    rows = query(con, sql, params)
    assert len(rows) == 1, sql
    return rows[0]


EXAMPLE_PLAY = """
select e.play_id
from events e
join fact_play f using (play_id)
where f.local_date between date '2026-11-01' and date '2026-11-30' and f.is_stream
group by e.play_id
having count(*) = 4 and count(distinct e.event_id) = 3
   and bool_or(e.event_type = 'play_end')
   and min(e.received_at) - min(e.event_at) > interval 2 day
   and any_value(f.tz) = 'America/Los_Angeles'
   and any_value(f.local_date) <> any_value(cast(f.start_at as date))
order by e.play_id
limit 1
"""

EXAMPLE_CHANGE = """
select c.user_id, c.plan, c.effective_at, c.received_at, a.home_tz, count(*) as plays
from plan_change c
join account a using (user_id)
join fact_play f on f.user_id = c.user_id
  and f.start_at >= c.effective_at and f.start_at < c.received_at
where c.plan = 'premium' and c.effective_at >= timestamptz '2026-11-01 00:00:00+00'
group by all
having count(*) >= 5
order by c.user_id
limit 1
"""


def run(
    data: dict[str, list[Row]],
    stream_ms: int = STREAM_MS,
    mutate: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Every figure the page shows, from one build of the model and the daily builds.

    `mutate` replaces model steps in every build, for the mutation runs the tests must fail.
    """
    base = mutate or {}
    con = build(data, stream_ms, base)
    metrics = steps("metrics")
    model = steps("model")
    m = {name: query(con, sql) for name, sql in metrics.items()}
    one = {name: rows[0] for name, rows in m.items() if len(rows) == 1}

    play = _one(con, EXAMPLE_PLAY)["play_id"]
    example_events = query(
        con,
        f"""select event_id, event_type, ms_played, end_reason,
                   timezone(tz, event_at) as local_at, received_at, tz
            from events where play_id = '{play}' order by received_at, event_id""",
    )
    example_fact = _one(
        con,
        f"""select play_id, user_key, track_key, local_date, ms_played, is_stream, is_skip,
                   timezone(tz, start_at) as local_start
            from fact_play where play_id = '{play}'""",
    )
    change = _one(con, EXAMPLE_CHANGE)
    versions = query(
        con,
        f"""select user_key, plan, timezone('{change["home_tz"]}', valid_from) as local_from
            from dim_user where user_id = '{change["user_id"]}' order by valid_from""",
    )

    retention = _one(con, model["retention"])
    wrong = one["retention_wrong"]
    plays = one["plays"]
    month = one["month"]
    by_plan = {
        (r["model"], r["plan"]): {
            **r,
            "skip_rate": pct(r["skips"], r["plays"]),
        }
        for r in m["by_plan"]
    }
    zones = m["day_by_zone"]
    full = query(con, steps("rebuild")["snapshot"])
    full_days = query(con, "select * from fact_user_day order by user_id, local_date")
    kept = daily(data, base)
    kept["con"].close()
    by_events = daily(data, base | swaps("events_only"), stop=OUTAGE)
    by_events["con"].close()
    renumbered = daily(data, base | swaps("renumber"), stop=KEY_BUILDS[1])
    renumbered["con"].close()
    later = kept["checks"][1:]  # the first build loads everything before 2 October at once
    marked = sorted(c["days_marked"] for c in later)
    at_key = renumbered["checks"][-1]
    return {
        "sources": {name: len(rows) for name, rows in data.items() if name != "tracks"},
        "counts": one["counts"],
        "plays": {
            **plays,
            "skip_rate": pct(plays["skips"], plays["plays"]),
            "stream_share": pct(plays["streams"], plays["plays"]),
        },
        "day": {
            "date": "2026-11-19",
            "zones": zones,
            "local": sum(z["local_day"] for z in zones),
            "utc": sum(z["utc_day"] for z in zones),
        },
        "zone_month": m["zone_month"],
        "month": {
            **month,
            "dau_mean": round(month["summed_dau"] / 30, 1),
            "stickiness": round(100 * month["summed_dau"] / 30 / month["mau"], 1),
            "streams_per_active_day": round(plays["streams"] / month["active_user_days"], 1),
            "approx_error": pct(month["mau_approx"] - month["mau"], month["mau"]),
        },
        "week": one["week"],
        "bridge": {**one["bridge"], "weighted": int(one["bridge"]["weighted"])},
        "credits": m["credits_shape"],
        "by_plan": [
            {"model": model_name, **{k: v for k, v in row.items() if k != "model"}}
            for (model_name, _), row in sorted(by_plan.items())
        ],
        "repointed": one["repointed"]["plays"],
        "orphans": one["orphans"],
        "daily": {
            "builds": kept["builds"],
            "days_marked_max": marked[-1],
            "days_marked_median": marked[len(marked) // 2],
            "oldest_day_age": max(
                (c["at"].date() - date.fromisoformat(c["oldest_day"])).days
                for c in later
                if c["oldest_day"] is not None  # a build may mark no day
            ),
            "off_version": sum(c["off_version"] for c in kept["checks"]),
            "incomplete": sum(c["incomplete"] for c in kept["checks"]),
            "shared_keys": sum(c["shared_keys"] for c in kept["checks"]),
            "rows": len(kept["rows"]),
            "rows_differ": differ(kept["rows"], full, PLAY),
            "user_days_differ": differ(kept["user_days"], full_days, USER_DAY),
        },
        "keys": {
            "kept": kept["keys"],
            "renumbered": renumbered["keys"],
            "rows": at_key["rows"],
            "rows_other_listener": at_key["other_listener"],
        },
        "billing_only": {
            "date": OUTAGE.date().isoformat(),
            "by_changes": {k: kept["billing_only"][k] for k in ("days_marked", "off_version")},
            "by_events": {k: by_events["billing_only"][k] for k in ("days_marked", "off_version")},
        },
        "hostile": hostile_runs(data, base),
        "past_retention": {
            "model": past_retention(data, base),
            "unannounced": past_retention(data, base | swaps("horizon")),
        },
        "month_close": one["month_close"],
        "approx": one["approx_spread"],
        "late_changes": {
            **one["late_changes"],
            "longest_days": round(one["late_changes"]["longest"] / 86_400, 1),
        },
        "month_end": one["month_end"],
        "late": {
            **one["late"],
            "first_build_share": pct(one["late"]["in_first_build"], one["late"]["streams"]),
            "longest_wait_days": round(one["late"]["longest_wait"] / 86_400, 1),
        },
        "sessions": one["sessions_split"],
        "retention": {
            "right": {**retention, "rate": pct(retention["retained"], retention["cohort"])},
            "wrong": {**wrong, "rate": pct(wrong["retained"], wrong["cohort"])},
        },
        "funnel": one["funnel"],
        "track_history": m["track_history"],
        "example_play": {"events": example_events, "fact": example_fact},
        "example_change": {**change, "versions": versions},
    }


def _probe(con: duckdb.DuckDBPyConnection) -> Row:
    """What is checked after the last build of the delayed, late and resent loads."""
    rebuild, metrics = steps("rebuild"), steps("metrics")
    listener = _one(
        con,
        """select (select count(distinct play_id) from events
                   where event_type in ('play_start', 'play_progress', 'play_end')
                     and play_id not in (select play_id from fact_play)) as missing,
                  (select sum(plays) from fact_user_day where user_id = $1) as snapshot_plays,
                  (select count(*) from fact_play where user_id = $1) as fact_plays,
                  (select sum(plays) from fact_user_day) as snapshot_all,
                  (select count(*) from fact_play) as fact_all,
                  (select min(valid_from) from dim_user
                   where user_id = $1 and plan = 'premium') as premium_from,
                  (select count(*) from fact_play f join dim_user u using (user_key)
                   where f.user_id = $1 and u.plan = 'premium') as premium_plays""",
        [RESENT],
    )
    labels = {r["label_id"]: r["streams"] for r in query(con, metrics["track_history"])}
    bridge = _one(con, metrics["bridge"])
    return {
        **_one(con, rebuild["left_behind"]),
        "missing": listener["missing"],
        RESENT: {
            k: listener[k]
            for k in ("snapshot_plays", "fact_plays", "premium_from", "premium_plays")
        },
        "snapshot_plays": listener["snapshot_all"],
        "fact_plays": listener["fact_all"],
        "buyer_streams": labels.get("lb21", 0),
        "retention": _one(con, steps("model")["retention"]),
        "weighted_streams": int(bridge["weighted"] or 0),  # no stream built: no weights
    }


def hostile_runs(data: dict[str, list[Row]], base: dict[str, str]) -> dict[str, Any]:
    """The delayed, late and resent loads through the daily builds, with the load faults, for the
    model and with each rule taken out.

    Each run is compared with one full build of the same rows. The batch chosen by the source's
    stamp is run on the delayed loads alone, without the held-back build or the faults: the late
    and resent rows mark so many days that they would hide what it loses.
    """

    def summary(rows: dict[str, list[Row]], swap: dict[str, str], faults: bool = True) -> Row:
        full = build(rows, swap=base)
        want = (
            query(full, steps("rebuild")["snapshot"]),
            query(full, "select * from fact_user_day"),
        )
        full.close()
        run = daily(rows, swap, hold=faults, faults=faults)
        con = run.pop("con")
        out = {
            "builds": run["builds"],
            "rows_differ": differ(run["rows"], want[0], PLAY),
            "user_days_differ": differ(run["user_days"], want[1], USER_DAY),
            "builds_flagged": sum(c["incomplete"] > 0 for c in run["checks"]),
            **{
                k: sum(c[k] for c in run["checks"])
                for k in ("incomplete", "off_version", "weights_off")
            },
            "shared_keys": max(c["shared_keys"] for c in run["checks"]),
            **_probe(con),
        }
        con.close()
        return out

    rows = hostile(data)
    repeated = build(rows, swap=base | swaps("repeated"))
    shared = "select count(*) - count(distinct user_key) as n from dim_user"
    by_repeats = {**_probe(repeated), "shared_keys": _one(repeated, shared)["n"]}
    repeated.close()
    first = next(c for c in data["plan_changes"] if c["user_id"] == RESENT)
    return {
        "input": {
            "resent_listener": RESENT,
            "resent_changes": len(data["plan_changes"]),
            "first_effective": first["effective_at"].isoformat(),
            "corrected_effective": (first["effective_at"] + CORRECTED[0]).isoformat(),
            "corrected_written": CORRECTED[1].isoformat(),
            "replayed": REPLAYED.isoformat(),
            "delay_minutes": DELAY.seconds // 60,
            "late_account": LATE_ACCOUNT[0],
            "account_loaded": LATE_ACCOUNT[1].isoformat(),
            "sale_loaded": LATE_SALE.isoformat(),
            "credits_resent": CREDITS_RESENT.isoformat(),
            "out_of_order": OUT_OF_ORDER.isoformat(),
            "crash": CRASH.isoformat(),
        },
        "model": summary(rows, base),
        "by_repeats": by_repeats,
        "by_events": summary(rows, base | swaps("events_only")),
        "by_high_water": summary(rows, base | swaps("high_water")),
        "by_stamp": summary(hostile(data, delay_only=True), base | swaps("stamp"), faults=False),
    }


# Raw events are deleted before 1 November, then a late track version and a late plan change cover
# October: the build must not rebuild a day whose events are gone.
PURGED = date(2026, 11, 1)
LATE_OLD = (
    datetime(2026, 10, 15, tzinfo=UTC),  # the track version's start
    datetime(2026, 10, 10, tzinfo=UTC),  # the plan change's start
    datetime(2026, 12, 9, 11, tzinfo=UTC),  # both written and loaded
)
MONTHS = """
select count(*) filter (where local_date < date '2026-11-01') as october,
       count(*) filter (where local_date >= date '2026-11-01') as november,
       (select count(distinct user_id) from dim_user) as listeners,
       (select count(distinct track_id) from dim_track) as tracks
from fact_play
"""


def past_retention(data: dict[str, list[Row]], base: dict[str, str]) -> Row:
    """One full build, the raw events before 1 November deleted, then one batch of late rows.

    The late rows are a new label for the most played track from 15 October, and a plan change
    from 10 October for the listener with the most October plays.
    """
    rebuild = steps("rebuild")
    con = fresh()
    load(con, data)
    build_batch(con, swap=base)
    before = _one(con, MONTHS)
    top = _one(
        con,
        """select (select track_id from fact_play group by all
                   order by count(*) desc, track_id limit 1) as track_id,
                  (select user_id from fact_play where local_date < date '2026-11-01'
                   group by all order by count(*) desc, user_id limit 1) as user_id""",
    )
    track = next(
        t
        for t in data["track_versions"]
        if t["track_id"] == top["track_id"] and t["valid_from"] < SALE
    )
    track_at, change_at, written = LATE_OLD
    con.execute(base.get("purge", rebuild["purge"]))
    late = {
        "track_versions": [
            {**track, "label_id": "lb22", "valid_from": track_at, "updated_at": written}
        ],
        "plan_changes": [
            {
                "change_id": "c-late",
                "user_id": top["user_id"],
                "plan": "premium",
                "effective_at": change_at,
                "received_at": written,
                "updated_at": written,
            }
        ],
    }
    load(con, late, 2, written)
    build_batch(con, swap=base)
    after = _one(con, MONTHS)
    check = _one(con, rebuild["check"])
    con.close()
    return {
        "purged_before": PURGED.isoformat(),
        "track": top["track_id"],
        "listener": top["user_id"],
        "before": before,
        "after": after,
        **{k: check[k] for k in ("days_marked", "oldest_day", "off_version")},
    }
