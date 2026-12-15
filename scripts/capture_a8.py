"""A8 real-time OLAP engines, captured on one ClickHouse server: parts, the sparse primary index,
merges, day partitions, a projection, a rollup and retried inserts, ReplacingMergeTree on one server
and on two shards, and the too-many-parts limit.

`uv run python scripts/capture_patterns.py a8` (or `uv run python scripts/capture_a8.py`) starts
sql/patterns/a8/compose.yml, runs sql/patterns/a8/cards.sql step by step over HTTP and writes
data/patterns/a8/captured/capture.json, then removes the container. Needs Docker. The rows come from
`sdde.olap.rides()` (seeded), every table keeps background merges off
(`min_parts_to_merge_at_once = 1000`) and every merge is an explicit OPTIMIZE, so a rerun writes the
same file. `--mutate` sorts ride_events by (event_time, station_id) instead and writes
results/a8/mutant-a8.json. `SDDE_A8_PORT` and `SDDE_A8_PROJECT` move the port and the compose
project name, so a capture can run beside another.
"""

import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sdde import olap

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "sql" / "patterns" / "a8"
OUT = ROOT / "data" / "patterns" / "a8" / "captured" / "capture.json"
MUTANT = ROOT / "results" / "a8" / "mutant-a8.json"
PORT = os.environ.get("SDDE_A8_PORT", "58123")
PROJECT = os.environ.get("SDDE_A8_PROJECT", "sdde-a8")
COMPOSE = ["docker", "compose", "--file", str(SQL / "compose.yml"), "--project-name", PROJECT]
URL = f"http://127.0.0.1:{PORT}/"
# EXPLAIN counts granules only with these two caches off (ClickHouse 25.9 and later).
NO_CACHE = {"use_query_condition_cache": "0", "use_skip_indexes_on_data_read": "0"}
QUERIES = ("station_hour", "station_week", "hour_all", "rider")
SMALL_INSERTS = 30

Row = list[Any]


def steps() -> dict[str, list[str]]:
    """The statements of cards.sql by step name, without comments, each without its semicolon."""
    text = (SQL / "cards.sql").read_text("utf-8")
    parts = re.split(r"^-- step: (\w+)\n", text, flags=re.M)[1:]
    out: dict[str, list[str]] = {}
    for name, body in zip(parts[::2], parts[1::2], strict=True):
        lines = [line for line in body.splitlines() if not line.startswith("--")]
        out[name] = [s.strip() for s in "\n".join(lines).split(";\n") if s.strip().rstrip(";")]
        out[name] = [s.removesuffix(";") for s in out[name]]
    return out


class ClickHouseError(Exception):
    def __init__(self, text: str) -> None:
        super().__init__(text)
        self.text = text


def run(sql: str, body: str = "", **settings: str) -> str:
    """One statement over the HTTP interface; settings go in the address."""
    address = URL + ("?" + urllib.parse.urlencode(settings) if settings else "")
    data = (sql + ("\n" + body if body else "")).encode()
    request = urllib.request.Request(address, data=data)
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.read().decode()
    except urllib.error.HTTPError as error:
        raise ClickHouseError(error.read().decode()) from error


def rows(sql: str, **settings: str) -> list[Row]:
    out = json.loads(run(sql + "\nFORMAT JSONCompact", **settings))
    return out["data"]


def explain(sql: str) -> dict[str, list[int]]:
    """Per index: [selected parts, initial parts, selected granules, initial granules]."""
    raw = run(f"EXPLAIN json = 1, indexes = 1 {sql}\nFORMAT TSVRaw", **NO_CACHE)
    plan = json.loads(raw)[0]["Plan"]
    while plan.get("Node Type") != "ReadFromMergeTree":
        plan = plan["Plans"][0]
    return {
        i["Type"]: [
            i["Selected Parts"],
            i["Initial Parts"],
            i["Selected Granules"],
            i["Initial Granules"],
        ]
        for i in plan["Indexes"]
    }


def tsv(batch: list[olap.Ride]) -> str:
    def when(t: int) -> str:
        return datetime.fromtimestamp(t, UTC).strftime("%Y-%m-%d %H:%M:%S")

    return "\n".join(
        f"{r.station_id}\t{when(r.event_time)}\t{r.ride_id}\t{r.rider_id}\t{r.bike_type}"
        for r in batch
    )


def read(step: str, tag: str) -> dict[str, Any]:
    """A query's plan counts and its answer; the rows it read come from the query log later."""
    [sql] = STEPS[step]
    return {"explain": explain(sql), "result": rows(sql, log_comment=tag, **NO_CACHE)}


def reads(tags: list[str]) -> dict[str, list[int]]:
    """Rows and bytes each tagged query read, from system.query_log."""
    run("SYSTEM FLUSH LOGS")
    quoted = ", ".join(f"'{t}'" for t in tags)
    found = rows(
        "SELECT log_comment, read_rows, read_bytes FROM system.query_log "
        f"WHERE type = 'QueryFinish' AND log_comment IN ({quoted}) ORDER BY log_comment"
    )
    return {r[0]: [int(r[1]), int(r[2])] for r in found}


def event(name: str) -> int:
    found = rows(f"SELECT value FROM system.events WHERE event = '{name}'")
    return int(found[0][0]) if found else 0


def engine() -> dict[str, Any]:
    merge_tree = (
        "index_granularity",
        "parts_to_delay_insert",
        "parts_to_throw_insert",
        "non_replicated_deduplication_window",
        "replicated_deduplication_window",
        "part_minmax_index_columns",
        "primary_key_ratio_of_unique_prefix_values_to_skip_suffix_columns",
    )
    session = (
        "async_insert",
        "wait_for_async_insert",
        "async_insert_busy_timeout_max_ms",
        "deduplicate_blocks_in_dependent_materialized_views",
    )
    return {
        "version": rows("SELECT version()")[0][0],
        "merge_tree": settings("system.merge_tree_settings", merge_tree),
        "session": settings("system.settings", session),
    }


def settings(table: str, names: tuple[str, ...]) -> dict[str, str]:
    listed = ", ".join(f"'{n}'" for n in names)
    found = rows(f"SELECT name, value FROM {table} WHERE name IN ({listed}) ORDER BY name")
    return {str(n): str(v) for n, v in found}


def part_rows(table: str) -> list[Row]:
    return rows(
        f"SELECT name, rows FROM system.parts WHERE table = '{table}' AND active "
        "ORDER BY min_block_number"
    )


def marks() -> dict[str, list[list[int]]]:
    """Per part: the first (station_id, event_time) of each granule with its row count, then the
    key of the part's last row with 0 rows, as ClickHouse's final mark holds it."""
    out: dict[str, list[list[int]]] = {}
    for part, _, count, first in rows(STEPS["marks"][0]):
        out.setdefault(str(part), []).append([int(first[0]), int(first[1]), int(count)])
    for part, last in rows(STEPS["last_rows"][0]):
        out[str(part)].append([int(last[0]), int(last[1]), 0])
    return out


def do(step: str, **settings: str) -> None:
    for sql in STEPS[step]:
        run(sql, **settings)


def small_inserts() -> dict[str, Any]:
    """Single-row inserts one after another into a table that refuses its 21st part."""
    do("small_inserts")
    delayed, rejected = event("DelayedInserts"), event("RejectedInserts")
    done, error = 0, ""
    for i in range(1, SMALL_INSERTS + 1):
        try:
            run(f"INSERT INTO ride_events_small VALUES (12, '2026-12-10 17:00:{i:02}', {i})")
            done += 1
        except ClickHouseError as failed:
            error = failed.text
            break
    message = re.sub(r" \([0-9a-f-]{36}\)", "", error.strip())
    parts = rows("SELECT count() FROM system.parts WHERE table = 'ride_events_small' AND active")
    return {
        "accepted": done,
        "parts": int(parts[0][0]),
        "error": message,
        "delayed": event("DelayedInserts") - delayed,
        "rejected": event("RejectedInserts") - rejected,
    }


def fixes() -> dict[str, int]:
    """The same 30 rows as one INSERT, as 30 inserts one after another with the defaults, and as 30
    inserts sent at once with and without async."""
    do("one_batch")
    for i in range(1, SMALL_INSERTS + 1):
        run(f"INSERT INTO ride_events_serial VALUES (12, '2026-12-10 17:00:{i:02}', {i})")
    values = ", ".join(f"(12, '2026-12-10 17:00:{i:02}', {i})" for i in range(1, SMALL_INSERTS + 1))
    run(f"INSERT INTO ride_events_batched VALUES {values}", async_insert="0")

    def at_once(table: str, **settings: str) -> None:
        def one(i: int) -> str:
            return run(
                f"INSERT INTO {table} VALUES (12, '2026-12-10 17:00:{i:02}', {i})", **settings
            )

        with ThreadPoolExecutor(SMALL_INSERTS) as pool:
            list(pool.map(one, range(1, SMALL_INSERTS + 1)))

    # A fixed 3-second buffer window, so all 30 land in one flush however the threads are scheduled.
    at_once(
        "ride_events_async",
        async_insert="1",
        async_insert_use_adaptive_busy_timeout="0",
        async_insert_busy_timeout_max_ms="3000",
    )
    at_once("ride_events_sync", async_insert="0")
    counted = rows(
        "SELECT table, count() FROM system.parts WHERE active AND table IN "
        "('ride_events_batched', 'ride_events_async', 'ride_events_sync', 'ride_events_serial') "
        "GROUP BY table ORDER BY table"
    )
    return {str(t): int(n) for t, n in counted}


def retries() -> dict[str, int]:
    """The same three-row batch inserted twice, as a client retries after a timeout. retry_window
    also feeds two rollups by views, one without a deduplication window and one with its own."""
    do("retry")
    for table in ("retry_plain", "retry_window"):
        for _ in range(2):
            run(f"INSERT INTO {table} VALUES (1), (2), (3)", async_insert="0")
    counted = rows(
        "SELECT (SELECT count() FROM retry_plain), (SELECT count() FROM retry_window), "
        "(SELECT countMerge(rides) FROM retry_rollup_plain), "
        "(SELECT countMerge(rides) FROM retry_rollup_window)"
    )
    plain, window, rollup_plain, rollup_window = (int(v) for v in counted[0])
    return {
        "plain": plain,
        "window": window,
        "rollup_plain": rollup_plain,
        "rollup_window": rollup_window,
    }


def daily(week: list[olap.Ride]) -> dict[str, Any]:
    """The eight batches into a table partitioned by day, merged, then the hour and the week."""
    do("daily")
    for batch in olap.batches(week):
        run("INSERT INTO ride_events_daily FORMAT TSV", tsv(batch), async_insert="0")
    parts_before = rows(
        "SELECT count() FROM system.parts WHERE table = 'ride_events_daily' AND active"
    )
    do("merge_daily")
    out: dict[str, Any] = {
        "parts_before": int(parts_before[0][0]),
        "parts": part_rows("ride_events_daily"),
        "queries": {},
    }
    for q in ("hour_all", "station_week"):
        [sql] = STEPS[q]
        sql = sql.replace("FROM ride_events", "FROM ride_events_daily")
        out["queries"][q] = {
            "explain": explain(sql),
            "result": rows(sql, log_comment=f"daily-{q}", **NO_CACHE),
        }
    return out


def open_station() -> dict[str, Any]:
    """Open rides at one station: the status table sorted by station, and a copy sorted by ride."""
    [sql] = STEPS["open_station"]
    do("status_by_id")
    out: dict[str, Any] = {}
    for tag, table in (("station", "ride_status"), ("ride", "ride_status_by_id")):
        query = sql.replace("ride_status FINAL", f"{table} FINAL")
        out[tag] = {
            "explain": explain(query),
            "result": rows(query, log_comment=f"open-{tag}", **NO_CACHE),
        }
    return out


def shards() -> dict[str, Any]:
    """ReplacingMergeTree on two shards: a ride's versions on both, then routed by ride_id."""
    do("shards")
    sql = STEPS["open_rides_final"][0]
    return {
        name: rows(sql.replace("ride_status FINAL", f"{name} FINAL"))
        for name in ("status_spread", "status_keyed")
    }


def capture(mutate: bool = False) -> dict[str, Any]:
    out: dict[str, Any] = {"kind": "run", "seed": olap.SEED, "engine": engine()}
    schema = STEPS["schema"][0]
    if mutate:
        schema = schema.replace(
            "ORDER BY (station_id, event_time)", "ORDER BY (event_time, station_id)"
        )
    run(schema)
    do("rollup")
    week = olap.rides()
    for batch in olap.batches(week):
        run("INSERT INTO ride_events FORMAT TSV", tsv(batch), async_insert="0")
    out["data"] = {
        "rides": len(week),
        "stations": olap.STATIONS,
        "batch": olap.BATCH,
        "first": datetime.fromtimestamp(min(r.event_time for r in week), UTC).isoformat(),
        "last": datetime.fromtimestamp(max(r.event_time for r in week), UTC).isoformat(),
    }

    def state(tag: str) -> dict[str, Any]:
        return {
            "parts": rows(STEPS["parts"][0]),
            "marks": marks(),
            "kept": {str(p): bool(k) for p, k in rows(STEPS["kept"][0])},
            "queries": {q: read(q, f"{tag}-{q}") for q in QUERIES},
        }

    out["before"] = state("before")
    rollup_parts = rows(
        "SELECT count(), sum(rows), sum(bytes_on_disk) FROM system.parts "
        "WHERE table = 'rides_by_hour' AND active"
    )
    out["rollup"] = {
        "parts_before": [int(v) for v in rollup_parts[0]],
        "split": rows(STEPS["rollup_rows"][0]),
        "parts": part_rows("rides_by_hour"),
    }
    do("merge")
    run("SYSTEM FLUSH LOGS")
    out["merge"] = rows(
        "SELECT part_name, merged_from, rows FROM system.part_log "
        "WHERE table = 'ride_events' AND event_type = 'MergeParts'"
    )
    out["after"] = state("after")
    do("keep_time")
    out["keep_time"] = {
        "kept": {str(p): bool(k) for p, k in rows(STEPS["kept"][0])},
        "hour_all": read("hour_all", "keep-hour_all"),
    }
    do("reset_time")
    out["daily"] = daily(week)
    do("projection")
    projection = rows(
        "SELECT count(), sum(rows), sum(bytes_on_disk) FROM system.projection_parts "
        "WHERE table = 'ride_events' AND name = 'by_rider' AND active"
    )
    out["projection"] = {
        "parts": [int(v) for v in projection[0]],
        "rider": rows(STEPS["rider"][0], log_comment="projection-rider", **NO_CACHE),
    }
    rollup_after = rows(
        "SELECT sum(rows), sum(bytes_on_disk) FROM system.parts "
        "WHERE table = 'rides_by_hour' AND active"
    )
    out["rollup"] |= {
        "rows_after": int(rollup_after[0][0]),
        "bytes_after": int(rollup_after[0][1]),
        "read": rows(STEPS["rollup_read"][0]),
        "riders_week": rows(STEPS["riders_week"][0])[0],
        "keys": rows(
            "SELECT uniqExact(station_id, toStartOfMinute(event_time)), "
            "uniqExact(station_id, toStartOfHour(event_time)), "
            "uniqExact(station_id, toDate(event_time)) FROM ride_events"
        )[0],
    }
    do("status")
    pipeline = run("EXPLAIN PIPELINE " + STEPS["open_rides_final"][0])
    out["status"] = {
        "plain": rows(STEPS["open_rides"][0], log_comment="status-plain", **NO_CACHE),
        "final": rows(STEPS["open_rides_final"][0], log_comment="status-final", **NO_CACHE),
        "parts": part_rows("ride_status"),
        "final_step": sorted(set(re.findall(r"ReplacingSorted \d+ → 1", pipeline))),
        "open_station": open_station(),
        "shards": shards(),
    }
    do("merge_status")
    out["status"]["merged"] = rows(STEPS["open_rides"][0])
    out["small_inserts"] = small_inserts()
    out["fixes"] = fixes()
    out["retry"] = retries()
    tags = [f"{t}-{q}" for t in ("before", "after") for q in QUERIES]
    extra = ["keep-hour_all", "daily-hour_all", "daily-station_week", "projection-rider"]
    out["reads"] = reads(
        [*tags, *extra, "status-plain", "status-final", "open-station", "open-ride"]
    )
    out["sql"] = {name: ";\n".join(statements) + ";" for name, statements in STEPS.items()}
    return out


STEPS = steps()


def captured(mutate: bool = False) -> dict[str, Any]:
    """Start the container, capture, and remove the container whatever happens."""
    subprocess.run([*COMPOSE, "up", "--detach", "--wait"], check=True)
    try:
        return capture(mutate)
    finally:
        subprocess.run([*COMPOSE, "down", "--volumes"], check=True)


def dump(result: dict[str, Any]) -> str:
    return json.dumps(result, indent=1, ensure_ascii=False) + "\n"


def main(mutate: bool = False) -> int:
    out = MUTANT if mutate else OUT
    result = captured(mutate)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(dump(result), encoding="utf-8", newline="\n")
    print(f"wrote {out.relative_to(ROOT).as_posix()} (ClickHouse {result['engine']['version']})")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv))
