"""P32 HyperLogLog distinct counts: our sketch beside DuckDB's own approx_count_distinct.

`uv run python scripts/capture_patterns.py p32` (or `uv run python scripts/capture_p32.py`) writes
data/patterns/p32/captured/capture.json. No Docker. Every row comes from a seeded generator (SEED
below), so a rerun writes the same file. `--mutate` sums the registers instead of keeping the
largest and writes results/p32/mutant-p32.json instead.

Two runs:
- small: one city, two days of app opens, a sketch of 16 registers (p = 4) that the page's stage
  steps through;
- week: three countries over seven days, one sketch of 16,384 registers (p = 14) per country and
  day, stored as (register, rank) rows in DuckDB and merged there with sql/patterns/p32/cards.sql,
  beside DuckDB's count(distinct) and approx_count_distinct over the raw events.
"""

import json
import random
import re
import sys
from collections.abc import Callable
from datetime import date, timedelta
from importlib import import_module
from pathlib import Path
from typing import Any

import duckdb

from sdde import hll

pa: Any = import_module("pyarrow")  # pyarrow ships no type stubs
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "patterns" / "p32" / "captured" / "capture.json"
SQL = ROOT / "sql" / "patterns" / "p32" / "cards.sql"
SEED = 20261214
SMALL_P, WEEK_P = 4, 14
MONDAY = date(2026, 12, 7)
DAYS = [MONDAY + timedelta(days=i) for i in range(7)]
# Riders whose home is each country, and the chance that one opens the app on a given day.
POOLS = {"PT": 40_000, "ES": 100_000, "FR": 160_000}
ACTIVE = 0.35
# Share of Portugal's riders who also ride in Spain this week, and their chance on each day there.
TRAVEL, TRAVEL_ACTIVE = 0.02, 0.3
OPENS = (1, 1, 2, 2, 3, 4)  # app opens on a day the rider is active
# Which value a register keeps, from the one it holds and the new one.
Keep = Callable[[int, int], int]


def steps() -> dict[str, str]:
    """The statements of cards.sql by step name, as the file holds them."""
    parts = re.split(r"^-- step: (\w+)\n", SQL.read_text("utf-8"), flags=re.M)[1:]
    return {parts[i]: parts[i + 1].strip() for i in range(0, len(parts), 2)}


def rows(con: duckdb.DuckDBPyConnection, sql: str) -> list[list[Any]]:
    out = con.execute(sql).fetchall()
    return [[v.isoformat() if isinstance(v, date) else v for v in row] for row in out]


def small(rng: random.Random, keep: Keep) -> dict[str, Any]:
    """Two days of app opens in Lisbon, for the stage.

    Every add comes with its hash bits, register and rank.
    """
    riders = [f"r-{n:04d}" for n in rng.sample(range(1, 10_000), 20)]
    monday = rng.sample(riders, 14)
    tuesday = rng.sample(monday, 7) + rng.sample([r for r in riders if r not in monday], 5)

    def day(active: list[str]) -> dict[str, Any]:
        opens = [r for r in active for _ in range(rng.choice(OPENS))]
        rng.shuffle(opens)
        sketch = hll.Sketch(SMALL_P)
        adds: list[dict[str, Any]] = []
        for rider in opens:
            add = sketch.add(rider)
            sketch.registers[add["register"]] = keep(add["before"], add["rank"])
            adds.append({**add, "after": sketch.registers[add["register"]]})
        return {
            "opens": len(opens),
            "exact": len(set(opens)),
            "adds": adds,
            "registers": sketch.registers,
            "estimate": sketch.estimate(),
        }

    mon, tue = day(monday), day(tuesday)
    union = [keep(a, b) for a, b in zip(mon["registers"], tue["registers"], strict=True)]
    both = len(set(monday) & set(tuesday))
    est = hll.estimate(union)
    return {
        "p": SMALL_P,
        "m": 1 << SMALL_P,
        "city": "Lisbon",
        "days": ["Monday", "Tuesday"],
        "monday": mon,
        "tuesday": tue,
        "union": {"exact": len(set(monday) | set(tuesday)), "registers": union, "estimate": est},
        "summed_days": mon["exact"] + tue["exact"],
        "intersection": {
            "exact": both,
            # From the whole-rider estimates the page shows, so its sum adds up on screen.
            "estimate": round(mon["estimate"]["estimate"])
            + round(tue["estimate"]["estimate"])
            - round(est["estimate"]),
        },
    }


def week_events(rng: random.Random) -> list[tuple[str, date, str]]:
    """App opens for seven days in three countries.

    Rider ids are global, so a traveller keeps theirs.
    """
    events: list[tuple[str, date, str]] = []
    travellers: list[str] = []
    first = 1
    for country, pool in POOLS.items():
        ids = [f"rider-{n:07d}" for n in range(first, first + pool)]
        first += pool
        for day in DAYS:
            for rider in ids:
                if rng.random() < ACTIVE:
                    events += [(country, day, rider)] * rng.choice(OPENS)
        if country == "PT":
            travellers = ids[: int(pool * TRAVEL)]
    for day in DAYS:
        for rider in travellers:
            if rng.random() < TRAVEL_ACTIVE:
                events += [("ES", day, rider)] * rng.choice(OPENS)
    return events


def week(rng: random.Random, keep: Keep) -> dict[str, Any]:
    events = week_events(rng)
    sql = steps()
    # One sketch per country and day, built from every open (a repeat changes nothing).
    sketches: dict[tuple[str, date], hll.Sketch] = {}
    riders: dict[tuple[str, date], set[str]] = {}
    places: dict[
        str, tuple[int, int]
    ] = {}  # a rider's register and rank never change, so hash each once
    for country, day, rider in events:
        key = (country, day)
        if key not in sketches:
            sketches[key], riders[key] = hll.Sketch(WEEK_P), set()
        if rider not in places:
            places[rider] = hll.place(hll.hash64(rider), WEEK_P)
        register, rank = places[rider]
        sketches[key].registers[register] = keep(sketches[key].registers[register], rank)
        riders[key].add(rider)

    def union(keys: list[tuple[str, date]]) -> hll.Sketch:
        out = hll.Sketch(WEEK_P)
        for key in keys:
            out.registers = [
                keep(a, b) for a, b in zip(out.registers, sketches[key].registers, strict=True)
            ]
        return out

    con = duckdb.connect()
    con.execute(sql["schema"])
    con.register(
        "e",
        pa.table(
            {
                "country": [e[0] for e in events],
                "day": [e[1] for e in events],
                "rider_id": [e[2] for e in events],
            }
        ),
    )
    con.execute("insert into events select * from e")
    pairs = [(c, d, i, r) for (c, d), s in sketches.items() for i, r in s.pairs()]
    con.register(
        "s",
        pa.table(
            {
                "country": [p[0] for p in pairs],
                "day": [p[1] for p in pairs],
                "register": pa.array([p[2] for p in pairs], pa.uint16()),
                "rank": pa.array([p[3] for p in pairs], pa.uint8()),
            }
        ),
    )
    con.execute("insert into daily_sketch select * from s")

    engine_daily = rows(con, sql["engine_daily"])
    ours = {(c, d.isoformat()): s.estimate() for (c, d), s in sketches.items()}
    daily = [
        {
            "country": c,
            "day": d,
            "exact": exact,
            "engine": engine,
            "ours": round(ours[c, d]["estimate"]),
            "used": ours[c, d]["used"],
            "registers_used": sum(1 for r in sketches[c, date.fromisoformat(d)].registers if r),
        }
        for c, d, exact, engine in engine_daily
    ]
    summed = dict(rows(con, sql["summed_days"]))
    engine_week = {c: (exact, engine) for c, exact, engine in rows(con, sql["engine_week"])}
    merged_sql = {
        c: {"empty": e, "raw": raw, "estimate": est}
        for c, e, raw, est in rows(con, sql["merge_week"])
    }
    weekly: list[dict[str, Any]] = []
    for country in POOLS:
        python = union([(country, d) for d in DAYS]).estimate()
        exact, engine = engine_week[country]
        weekly.append(
            {
                "country": country,
                "summed_days": summed[country],
                "exact": exact,
                "engine": engine,
                "ours": round(merged_sql[country]["estimate"]),
                "used": python["used"],
                "python_estimate": python["estimate"],
                "sql_estimate": merged_sql[country]["estimate"],
            }
        )
    everyone = {r for key in riders for r in riders[key]}
    all_week = union(list(sketches)).estimate()

    def overlap(name: str, a: list[tuple[str, date]], b: list[tuple[str, date]]) -> dict[str, Any]:
        ra = set[str]().union(*(riders[k] for k in a))
        rb = set[str]().union(*(riders[k] for k in b))
        ea, eb, eu = (round(union(k).estimate()["estimate"]) for k in (a, b, a + b))
        return {
            "name": name,
            "a": len(ra),
            "b": len(rb),
            "union": len(ra | rb),
            "exact": len(ra & rb),
            "estimate_a": ea,
            "estimate_b": eb,
            "estimate_union": eu,
            "estimate": ea + eb - eu,
        }

    return {
        "p": WEEK_P,
        "m": 1 << WEEK_P,
        "bytes_6_bit": (1 << WEEK_P) * 6 // 8,
        "standard_error": hll.standard_error(1 << WEEK_P),
        "days": [d.isoformat() for d in DAYS],
        "pools": POOLS,
        "events": len(events),
        "sketch_rows": len(pairs),
        "daily": daily,
        "weekly": weekly,
        "all": {
            "exact": len(everyone),
            "summed_countries": sum(w["exact"] for w in weekly),
            "ours": round(all_week["estimate"]),
            "used": all_week["used"],
        },
        "overlaps": [
            overlap("PT riders on Monday and on Sunday", [("PT", DAYS[0])], [("PT", DAYS[6])]),
            overlap(
                "riders in both PT and ES this week",
                [("PT", d) for d in DAYS],
                [("ES", d) for d in DAYS],
            ),
        ],
        "duckdb": duckdb.__version__,
    }


def capture(keep: Keep = max) -> dict[str, Any]:
    rng = random.Random(SEED)
    return {
        "kind": "run",
        "seed": SEED,
        "hash": "first 8 bytes of SHA-256, big-endian",
        "small": small(rng, keep),
        "week": week(rng, keep),
        "sql": steps(),
    }


def _summed(a: int, b: int) -> int:
    """The mutation: two ranks added instead of the larger kept."""
    return a + b if a and b else a or b


def main(mutate: bool = False) -> int:
    out = ROOT / "results" / "p32" / "mutant-p32.json" if mutate else OUT
    result = capture(_summed if mutate else max)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} (DuckDB {result['week']['duckdb']})")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
