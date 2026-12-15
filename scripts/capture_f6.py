"""F6 feature stores: point-in-time joins on DuckDB beside a latest-value join, seeded.

`uv run python scripts/capture_patterns.py f6` (or `uv run python scripts/capture_f6.py`) writes
data/patterns/f6/captured/capture.json. No Docker. Every row comes from a seeded generator (SEED
below), so a rerun writes the same file. `--mutate` makes the online store ignore its TTL and writes
results/f6/mutant-f6.json instead.

Three days of card payments. A stream job writes one feature row per payment: the card's payments in
the 10 minutes up to and including it, with the payment's time as its event time and the moment it
reached the online store as its created time. Each write is its own request, so a slow one (a retry
after a timeout) can land after the card's next row. On day 1 at 14:00 a repair job replays 13:00 to
14:00 from Kafka while the live job runs, so old rows are written again. The online store keeps the
newest row per card by event time and refuses an older or equal one.
- Day 1 builds the training rows on DuckDB (sql/patterns/f6/cards.sql): the online store's latest
  value, Feast's default join (event time at or before the label), an ASOF join on event time before
  the label, the last row written before the label, and the newest event time among the rows written
  before the label, all but the first with a 10-minute TTL.
- Day 2 is served from the online store, and each day-1 rule is scored on what was served. A what-if
  on day 2 stops the job for 20 minutes and counts what a scorer without a freshness check flags.
- Day 3: the scoring service logs what it served. Version 2, from 12:00, drops the TTL check. The
  log is compared with the point-in-time join on DuckDB.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false

import json
import math
import random
import re
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any

import duckdb
import pyarrow as pa

from sdde.feature_store import OnlineStore, Row, auc, flag_rule, score, window_counts

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "f6" / "captured" / "capture.json"
SQL = ROOT / "sql" / "patterns" / "f6" / "cards.sql"
SEED = 20261214
DAYS = [date(2026, 12, 7), date(2026, 12, 8), date(2026, 12, 9)]
CARDS = 4_000
A_DAY = 2.5  # mean good payments per card and day
FOLLOW = 0.25  # chance a good payment is followed by another 1 to 8 minutes later
STOLEN = 0.02  # share of the day's active cards whose details are stolen that day
BURST = (3, 7)  # fraud payments in a burst, 10 to 60 seconds apart; then the card is blocked
WINDOW = TTL = timedelta(minutes=10)
RELEASE = datetime(2026, 12, 9, 12, 0)  # scoring service version 2 drops the TTL check
SLO = timedelta(seconds=90)
REPLAY = (datetime(2026, 12, 7, 13), datetime(2026, 12, 7, 14))  # replayed in 10 minutes from 14:00
STALL = (datetime(2026, 12, 8, 14), timedelta(minutes=20))  # the what-if: the job stops on day 2
STALE = timedelta(minutes=2)  # the scorer's freshness limit: the newest row's age


def steps() -> dict[str, str]:
    """The statements of cards.sql by step name, as the file holds them."""
    parts = re.split(r"^-- step: (\w+)\n", SQL.read_text("utf-8"), flags=re.M)[1:]
    return {parts[i]: parts[i + 1].strip() for i in range(0, len(parts), 2)}


def poisson(rng: random.Random, mean: float) -> int:
    limit, k, p = math.exp(-mean), 0, rng.random()
    while p > limit:
        k += 1
        p *= rng.random()
    return k


def at(day: date, ms: int) -> datetime:
    return datetime.combine(day, time()) + timedelta(milliseconds=ms)


def lag(rng: random.Random) -> timedelta:
    """How long a feature row takes from the payment to the online store."""
    roll = rng.random()
    low, high = (2, 20) if roll < 0.9 else (20, 60) if roll < 0.99 else (60, 180)
    return timedelta(milliseconds=rng.randint(low * 1000, high * 1000))


def payments(rng: random.Random) -> list[dict[str, Any]]:
    """Every payment of the three days, in time order, with its label."""
    cards = [f"card-{n:04d}" for n in range(1, CARDS + 1)]
    blocked: set[str] = set()
    out: list[tuple[datetime, str, bool]] = []
    day_ms = 24 * 3600 * 1000
    for day in DAYS:
        active = [c for c in cards if c not in blocked]
        stolen = dict.fromkeys(rng.sample(active, round(len(active) * STOLEN)), 0)
        for card in stolen:
            stolen[card] = rng.randint(0, day_ms - 3600 * 1000)
        for card in active:
            good: list[int] = []
            for _ in range(poisson(rng, A_DAY)):
                ms = rng.randint(0, day_ms - 1)
                good.append(ms)
                if rng.random() < FOLLOW:
                    good.append(min(ms + rng.randint(60_000, 480_000), day_ms - 1))
            if card in stolen:
                start = stolen[card]
                good = [ms for ms in good if ms < start]  # blocked after the burst
                ms = start
                for _ in range(rng.randint(*BURST)):
                    out.append((at(day, ms), card, True))
                    ms += rng.randint(10_000, 60_000)
                blocked.add(card)
            out += [(at(day, ms), card, False) for ms in good]
    out.sort()
    return [
        {"payment_id": i, "card_id": c, "ts": t, "is_fraud": f}
        for i, (t, c, f) in enumerate(out, start=1)
    ]


def feature_rows(rng: random.Random, pays: list[dict[str, Any]]) -> list[Row]:
    """One row per payment, computed in order per card; each write lands after its own lag."""
    by_card: dict[str, list[datetime]] = {}
    for p in pays:
        by_card.setdefault(p["card_id"], []).append(p["ts"])
    rows: list[Row] = []
    for card in sorted(by_card):
        times = by_card[card]
        for t, n in zip(times, window_counts(times, WINDOW), strict=True):
            rows.append(Row(card, t, t + lag(rng), n))
    return rows


def replayed(rows: list[Row]) -> list[Row]:
    """The repair job: the rows of REPLAY written again in event order, six times as fast."""
    start, end = REPLAY
    return [
        Row(r.card_id, r.event_ts, end + (r.event_ts - start) / 6, r.value)
        for r in sorted(rows, key=lambda r: r.event_ts)
        if start <= r.event_ts < end
    ]


def out_of_order(rows: list[Row]) -> list[Row]:
    """Live rows that landed after a newer row of the same card."""
    newest: dict[str, datetime] = {}
    late: list[Row] = []
    for r in sorted(rows, key=lambda r: r.created_ts):
        if r.event_ts < newest.get(r.card_id, datetime.min):
            late.append(r)
        newest[r.card_id] = max(r.event_ts, newest.get(r.card_id, datetime.min))
    return late


def serve(pays: list[dict[str, Any]], rows: list[Row], ttl: timedelta) -> list[dict[str, Any]]:
    """Replay writes (at their created time) and reads (at each payment) against the online store.

    A write at the same instant as a read lands first, as `created_ts <= ts` in the SQL. `age` is
    the freshness signal at the read: its time minus the newest event time written so far.
    """
    store = OnlineStore(ttl)
    events = [(r.created_ts, 0, i) for i, r in enumerate(rows)]
    events += [(p["ts"], 1, i) for i, p in enumerate(pays)]
    served: list[dict[str, Any]] = [{} for _ in pays]
    newest = datetime.min
    for _, kind, i in sorted(events):
        if kind == 0:
            store.write(rows[i])
            newest = max(newest, rows[i].event_ts)
            continue
        p = pays[i]
        held = store.rows.get(p["card_id"])
        served[i] = {
            "v1": store.read(p["card_id"], p["ts"]),
            "v2": held.value if held else 0,  # version 2: no TTL check
            "age": p["ts"] - newest,
        }
    return served


def stall(pays: list[dict[str, Any]], rows: list[Row], k: int) -> dict[str, Any]:
    """What-if: the job stops at STALL for its length, then writes its backlog in event order.

    Scored with the day-1 rule "flag when count >= k", once as served and once with the freshness
    check: a read whose newest row is older than STALE goes to the fallback instead.
    """
    start, length = STALL
    end = start + length
    backlog = sorted((r for r in rows if start <= r.created_ts < end), key=lambda r: r.event_ts)
    moved = {id(r): end + timedelta(milliseconds=20 * i) for i, r in enumerate(backlog)}
    late = [Row(r.card_id, r.event_ts, moved.get(id(r), r.created_ts), r.value) for r in rows]
    normal, stopped = serve(pays, rows, TTL), serve(pays, late, TTL)
    day = [i for i, p in enumerate(pays) if p["ts"].date() == start.date()]
    during = [i for i in day if start <= pays[i]["ts"] < end]
    fraud = [i for i in during if pays[i]["is_fraud"]]
    lags = [r.created_ts - r.event_ts for r in late if r.event_ts.date() == start.date()]
    return {
        "start": start.isoformat(),
        "minutes": length.seconds // 60,
        "stale_after_s": STALE.seconds,
        "max_age_s_otherwise": round(max(normal[i]["age"] for i in day).total_seconds(), 1),
        "reads": len(during),
        "fraud": len(fraud),
        "fraud_flagged_normally": sum(normal[i]["v1"] >= k for i in fraud),
        "fraud_flagged_in_stop": sum(stopped[i]["v1"] >= k for i in fraud),
        "reads_served_0": sum(stopped[i]["v1"] == 0 for i in during),
        "to_fallback": sum(stopped[i]["age"] > STALE for i in during),
        "fraud_to_fallback": sum(stopped[i]["age"] > STALE for i in fraud),
        "fallback_otherwise": sum(normal[i]["age"] > STALE for i in day),
        "backlog": len(backlog),
        "max_lag_s": round(max(lags).total_seconds(), 1),
        "day_within_slo": sum(x <= SLO for x in lags),
        "day_rows": len(lags),
    }


def table(con: duckdb.DuckDBPyConnection, name: str, columns: dict[str, Any]) -> None:
    con.register("src", pa.table(columns))
    con.execute(f"insert into {name} select * from src")
    con.unregister("src")


def hhmmss(t: datetime) -> str:
    return t.strftime("%H:%M:%S")


def example(
    pays: list[dict[str, Any]], rows: list[Row], joins: dict[str, dict[int, int]]
) -> dict[str, Any]:
    """The first day-1 fraud payment where the three joins give three different values."""
    p = next(
        p
        for p in pays
        if p["is_fraud"]
        and p["ts"].date() == DAYS[0]
        and len({joins[j][p["payment_id"]] for j in joins}) == 3
    )
    mine = [r for r in rows if r.card_id == p["card_id"] and r.event_ts.date() == DAYS[0]]
    before_event = max((r for r in mine if r.event_ts < p["ts"]), key=lambda r: r.event_ts)
    before_created = max(
        (r for r in mine if r.created_ts <= p["ts"]), key=lambda r: (r.event_ts, r.created_ts)
    )
    labels = {q["payment_id"]: q["is_fraud"] for q in pays}
    card_pays = [q for q in pays if q["card_id"] == p["card_id"]]
    return {
        "payment_id": p["payment_id"],
        "card_id": p["card_id"],
        "ts": hhmmss(p["ts"]),
        "is_fraud": p["is_fraud"],
        "rows": [
            {
                "event": hhmmss(r.event_ts),
                "created": hhmmss(r.created_ts),
                "lag_s": round((r.created_ts - r.event_ts).total_seconds(), 1),
                "value": r.value,
                "fraud": labels[next(q["payment_id"] for q in card_pays if q["ts"] == r.event_ts)],
            }
            for r in mine
        ],
        "latest": {"event": hhmmss(mine[-1].event_ts), "value": joins["latest"][p["payment_id"]]},
        "as_of_event": {
            "event": hhmmss(before_event.event_ts),
            "value": joins["event"][p["payment_id"]],
        },
        "as_of_created": {
            "event": hhmmss(before_created.event_ts),
            "created": hhmmss(before_created.created_ts),
            "value": joins["created"][p["payment_id"]],
        },
    }


def brief(r: Row) -> dict[str, Any]:
    return {"event": hhmmss(r.event_ts), "created": hhmmss(r.created_ts), "value": r.value}


def old_against_new(
    pays: list[dict[str, Any]], rows: list[Row], again: list[Row], joins: dict[str, dict[int, int]]
) -> dict[str, Any]:
    """Day-1 payments where the last row written differs from the newest one, by cause."""
    by_card: dict[str, list[Row]] = {}
    for r in rows + again:
        by_card.setdefault(r.card_id, []).append(r)
    replays = set(map(id, again))
    out: dict[str, Any] = {"out_of_order": 0, "replay": 0}
    for p in pays:
        if (
            p["ts"].date() != DAYS[0]
            or joins["last"][p["payment_id"]] == joins["created"][p["payment_id"]]
        ):
            continue
        written = [r for r in by_card[p["card_id"]] if r.created_ts <= p["ts"]]
        last = max(written, key=lambda r: r.created_ts)
        kept = max(written, key=lambda r: (r.event_ts, r.created_ts))
        cause = "replay" if id(last) in replays else "out_of_order"
        out[cause] += 1
        out.setdefault(
            f"{cause}_example",
            {
                "card_id": p["card_id"],
                "ts": hhmmss(p["ts"]),
                "last_written": brief(last) | {"answer": joins["last"][p["payment_id"]]},
                "store_held": brief(kept) | {"answer": joins["created"][p["payment_id"]]},
            },
        )
    return out


def capture(ttl: timedelta = TTL) -> dict[str, Any]:
    rng = random.Random(SEED)
    pays = payments(rng)
    live = feature_rows(rng, pays)
    again = replayed(live)
    rows = live + again
    served = serve(pays, rows, ttl)
    sql = steps()

    con = duckdb.connect()
    con.execute(sql["schema"])
    table(
        con,
        "payments",
        {
            "payment_id": pa.array([p["payment_id"] for p in pays], pa.int32()),
            "card_id": [p["card_id"] for p in pays],
            "ts": pa.array([p["ts"] for p in pays], pa.timestamp("ms")),
            "is_fraud": [p["is_fraud"] for p in pays],
        },
    )
    table(
        con,
        "card_features",
        {
            "card_id": [r.card_id for r in rows],
            "event_ts": pa.array([r.event_ts for r in rows], pa.timestamp("ms")),
            "created_ts": pa.array([r.created_ts for r in rows], pa.timestamp("ms")),
            "txn_count_10m": pa.array([r.value for r in rows], pa.int32()),
        },
    )
    # The scoring service logs from day 2 on: version 1, then version 2 from 12:00 on day 3.
    logged = [
        (p, "v2" if p["ts"] >= RELEASE else "v1", s["v2" if p["ts"] >= RELEASE else "v1"])
        for p, s in zip(pays, served, strict=True)
        if p["ts"].date() >= DAYS[1]
    ]
    table(
        con,
        "serving_log",
        {
            "payment_id": pa.array([p["payment_id"] for p, _, _ in logged], pa.int32()),
            "card_id": [p["card_id"] for p, _, _ in logged],
            "ts": pa.array([p["ts"] for p, _, _ in logged], pa.timestamp("ms")),
            "app_version": [v for _, v, _ in logged],
            "txn_count_10m": pa.array([s for _, _, s in logged], pa.int32()),
        },
    )
    con.execute(sql["materialize"])
    online_keys = con.execute("select count(*) from online_store").fetchone()
    joins = {
        name: dict(con.execute(sql[step]).fetchall())
        for name, step in (
            ("latest", "latest_value"),
            ("feast", "feast_default"),
            ("event", "as_of_event"),
            ("last", "last_written"),
            ("created", "as_of_created"),
        )
    }

    train = [p for p in pays if p["ts"].date() == DAYS[0]]
    labels = [p["is_fraud"] for p in train]
    live_i = [i for i, p in enumerate(pays) if p["ts"].date() == DAYS[1]]
    live_labels = [pays[i]["is_fraud"] for i in live_i]
    live_values = [served[i]["v1"] for i in live_i]
    # The day-1 rows each join gives, checked against the online store's own answer on day 1.
    day1_served = [served[i]["v1"] for i, p in enumerate(pays) if p["ts"].date() == DAYS[0]]
    training: list[dict[str, Any]] = []
    ks: dict[str, int] = {}
    for name in ("latest", "feast", "event", "created"):
        values = [joins[name][p["payment_id"]] for p in train]
        rule = flag_rule(values, labels)
        k = ks[name] = int(rule["k"])
        training.append(
            {
                "join": name,
                "auc": round(auc(values, labels), 3),
                "rule": {key: round(v, 3) for key, v in rule.items()},
                "served_auc": round(auc(live_values, live_labels), 3),
                "served": {
                    key: round(v, 3) for key, v in score(live_values, live_labels, k).items()
                },
                "differs_from_served_day1": sum(
                    v != s for v, s in zip(values, day1_served, strict=True)
                ),
                "fraud_mean": round(
                    sum(v for v, y in zip(values, labels, strict=True) if y) / sum(labels), 2
                ),
                "good_mean": round(
                    sum(v for v, y in zip(values, labels, strict=True) if not y)
                    / (len(labels) - sum(labels)),
                    2,
                ),
            }
        )

    skew = [
        {"app_version": v, "reads": n, "mismatches": m}
        for v, n, m in con.execute(sql["skew_check"]).fetchall()
    ]
    fresh = con.execute(sql["freshness"]).fetchone()
    assert fresh is not None, "the freshness query returns one row"
    count, p50, p99, top, within = fresh

    # A backfill replays day 1's rows into the online store after day 3, once with the store's own
    # rule (never move a card back in time) and once with a plain overwrite. Then a correction: each
    # card's newest row again, same event time, a new value.
    end = OnlineStore(ttl)
    for r in sorted(rows, key=lambda r: r.created_ts):
        end.write(r)
    newest = dict(end.rows)
    day1 = [r for r in live if r.event_ts.date() == DAYS[0]]
    kept = sum(not end.write(r) for r in day1)
    plain = dict(newest)
    for r in day1:
        plain[r.card_id] = r
    moved_back = sum(plain[c] != newest[c] for c in newest)
    corrected = sum(
        not end.write(Row(r.card_id, r.event_ts, r.created_ts + timedelta(days=1), r.value + 1))
        for r in newest.values()
    )

    per_day = [
        {
            "day": d.isoformat(),
            "payments": sum(p["ts"].date() == d for p in pays),
            "fraud": sum(p["is_fraud"] and p["ts"].date() == d for p in pays),
            "cards": len({p["card_id"] for p in pays if p["ts"].date() == d}),
        }
        for d in DAYS
    ]
    return {
        "kind": "run",
        "seed": SEED,
        "days": [d.isoformat() for d in DAYS],
        "cards": CARDS,
        "window_minutes": WINDOW.seconds // 60,
        "ttl_minutes": TTL.seconds // 60,
        "release": RELEASE.isoformat(),
        "slo_seconds": SLO.seconds,
        "per_day": per_day,
        "feature_rows": len(live),
        "feature_rows_day1": len(day1),
        "out_of_order_rows": len(out_of_order(live)),
        "out_of_order_rows_day1": sum(r.event_ts.date() == DAYS[0] for r in out_of_order(live)),
        "replay": {
            "from": REPLAY[0].isoformat(),
            "to": REPLAY[1].isoformat(),
            "rows": len(again),
        },
        "last_written": old_against_new(pays, live, again, joins),
        "online_keys_at_midnight": online_keys[0] if online_keys else 0,
        "example": example(pays, live, {j: joins[j] for j in ("latest", "event", "created")}),
        "training": training,
        "skew": skew,
        "freshness": {
            "rows": count,
            "p50_s": p50,
            "p99_s": p99,
            "max_s": top,
            "within_slo": within,
        },
        "backfill": {
            "replayed": len(day1),
            "refused": kept,
            "cards_moved_back_by_overwrite": moved_back,
            "cards": len(newest),
            "corrections_refused": corrected,
        },
        "stall": stall(pays, rows, ks["created"]),
        "duckdb": duckdb.__version__,
        "sql": sql,
    }


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "f6" / "mutant-f6.json" if mutate else OUT
    result = capture(timedelta(days=365) if mutate else TTL)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} (DuckDB {result['duckdb']})")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
