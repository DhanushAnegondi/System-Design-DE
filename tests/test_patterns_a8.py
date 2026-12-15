"""A8 real-time OLAP: the sparse-index rule, the seeded rides and the committed ClickHouse run.

The rule in `sdde.olap` is checked twice: on keys worked by hand below, and against every granule
count ClickHouse reported in the run. The run's answers are checked against the same seeded rows
counted in Python.

`SDDE_CAPTURE=results/a8/mutant-a8.json` points the capture tests at the mutated run (sorted by
event_time first), which must fail them.
"""

import json
import os
import sys
from collections import Counter
from functools import cache
from pathlib import Path
from typing import Any

import pytest

from sdde import olap

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "a8" / "captured" / "capture.json"
sys.path.insert(0, str(ROOT / "scripts"))

import capture_a8  # noqa: E402

H0, H1 = olap.utc("2026-12-10 17:00:00"), olap.utc("2026-12-10 17:59:59")
BOXES = {
    "station_hour": olap.Box(12, 12, H0, H1),
    "station_week": olap.Box(12, 12, 0, olap.NEVER),
    "hour_all": olap.Box(0, 65_535, H0, H1),
    "rider": olap.Box(0, 65_535, 0, olap.NEVER),
}


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


@cache
def week() -> tuple[olap.Ride, ...]:
    return tuple(olap.rides())


# --- the rule, on keys worked by hand -------------------------------------------------------------

T = 1_000  # any time; the hour below is [T, T + 100]
HOUR = olap.Box(0, 65_535, T, T + 100)


@pytest.mark.parametrize(
    ("low", "high", "box", "expected"),
    [
        # One station from 900 to 950: before the hour, so it cannot match.
        ((7, 900), (7, 950), HOUR, False),
        ((7, 900), (7, 1050), HOUR, True),
        # Stations 7 and 8 only: 7 from 1200 on, 8 up to 950. Neither reaches the hour.
        ((7, 1200), (8, 950), HOUR, False),
        ((7, 1200), (8, 1050), HOUR, True),  # station 8 at 1000 to 1050
        # Station 8 lies wholly between: every time of day.
        ((7, 1200), (9, 0), HOUR, True),
        # A station filter: 12 is not in [7, 11].
        ((7, 0), (11, 0), olap.Box(12, 12, 0, olap.NEVER), False),
        ((7, 0), (12, 5), olap.Box(12, 12, 0, olap.NEVER), True),  # rows of 12 up to time 5
        ((7, 0), (12, 5), olap.Box(12, 12, 10, 20), False),  # ...but none at 10 to 20
    ],
)
def test_may_hold(low: olap.Key, high: olap.Key, box: olap.Box, expected: bool) -> None:
    assert olap.may_hold(low, high, box) is expected


def test_granules_skip_what_the_marks_rule_out() -> None:
    marks = [(1, 0), (5, 0), (12, 300), (12, 900), (20, 0)]
    assert olap.granules(marks, olap.Box(12, 12, 400, 500)) == [2]
    assert olap.granules(marks, olap.Box(12, 12, 0, olap.NEVER)) == [1, 2, 3]
    assert olap.granules(marks, olap.Box(30, 30, 0, olap.NEVER)) == []


def test_the_index_drops_event_time_when_the_station_changes_at_nine_marks_in_ten() -> None:
    # 9 changes over 10 marks is 0.9: dropped. 8 over 10 is kept.
    dropped = [(i, 5) for i in range(10)]
    kept = [(0, 5), (0, 6), *[(i, 5) for i in range(1, 9)]]
    assert not olap.keeps_time(dropped) and olap.keeps_time(kept)
    # With event_time dropped, a time filter alone skips nothing.
    assert olap.granules(dropped, olap.Box(0, 65_535, 900, 950)) == list(range(9))


def test_part_min_max_on_event_time() -> None:
    assert olap.part_may_hold(100, 200, olap.Box(0, 9, 150, 160))
    assert not olap.part_may_hold(100, 200, olap.Box(0, 9, 201, 300))


def test_the_rides_are_seeded_and_arrive_in_eight_batches() -> None:
    rows = week()
    assert len(rows) == olap.RIDES and tuple(olap.rides()) == rows
    assert sorted(r.ride_id for r in rows) == list(range(1, olap.RIDES + 1))
    by_id = sorted(rows, key=lambda r: r.ride_id)
    assert all(a.event_time <= b.event_time for a, b in zip(by_id, by_id[1:], strict=False))
    assert [len(b) for b in olap.batches(list(rows))] == [olap.BATCH] * 8
    assert {r.station_id for r in rows} <= set(range(1, olap.STATIONS + 1))


# --- the run --------------------------------------------------------------------------------------


def test_engine_and_its_defaults(cap: Any) -> None:
    assert cap["engine"] == {
        "version": "26.11.20.21",
        "merge_tree": {
            "index_granularity": "8192",
            "non_replicated_deduplication_window": "0",
            "part_minmax_index_columns": "partition_key_only",
            "parts_to_delay_insert": "1000",
            "parts_to_throw_insert": "3000",
            "primary_key_ratio_of_unique_prefix_values_to_skip_suffix_columns": "0.9",
            "replicated_deduplication_window": "10000",
        },
        "session": {
            "async_insert": "1",
            "async_insert_busy_timeout_max_ms": "200",
            "deduplicate_blocks_in_dependent_materialized_views": "1",
            "wait_for_async_insert": "1",
        },
    }


def test_each_insert_is_one_sorted_part_then_one_merge(cap: Any) -> None:
    before = cap["before"]["parts"]
    assert [p[:2] for p in before] == [[f"202612_{i}_{i}_0", olap.BATCH] for i in range(1, 9)]
    for name, marks in cap["before"]["marks"].items():
        keys = [(m[0], m[1]) for m in marks]
        assert keys == sorted(keys), name
        assert sum(m[2] for m in marks) == olap.BATCH and len(marks) == 6  # 5 granules + last row
    assert cap["merge"] == [["202612_1_8_1", [p[0] for p in before], olap.RIDES]]
    [after] = cap["after"]["parts"]
    assert after[:3] == ["202612_1_8_1", olap.RIDES, 44]  # 43 granules and the final mark


def test_the_rule_matches_every_count_clickhouse_reported(cap: Any) -> None:
    for state in ("before", "after"):
        times = {p[0]: (olap.utc(p[3]), olap.utc(p[4])) for p in cap[state]["parts"]}
        marks = {p: [(m[0], m[1]) for m in ms] for p, ms in cap[state]["marks"].items()}
        assert cap[state]["kept"] == {p: olap.keeps_time(m) for p, m in marks.items()}
        for query, box in BOXES.items():
            parts = [p for p in marks if olap.part_may_hold(*times[p], box)]
            picked = sum(len(olap.granules(marks[p], box)) for p in parts)
            index = cap[state]["queries"][query]["explain"]
            assert index["Min-Max"][0] == len(parts), (state, query)
            assert index["PrimaryKey"][2] == picked, (state, query)


def test_rows_read_are_the_rows_of_the_granules_not_skipped(cap: Any) -> None:
    for state in ("before", "after"):
        times = {p[0]: (olap.utc(p[3]), olap.utc(p[4])) for p in cap[state]["parts"]}
        for query, box in BOXES.items():
            rows = 0
            for part, ms in cap[state]["marks"].items():
                if olap.part_may_hold(*times[part], box):
                    keys = [(m[0], m[1]) for m in ms]
                    rows += sum(ms[i][2] for i in olap.granules(keys, box))
            assert cap["reads"][f"{state}-{query}"][0] == rows, (state, query)


def test_the_merge_helps_station_reads_and_hurts_hour_reads(cap: Any) -> None:
    pk = {
        s: {q: cap[s]["queries"][q]["explain"]["PrimaryKey"] for q in BOXES}
        for s in ("before", "after")
    }
    reads = {k: v[0] for k, v in cap["reads"].items()}
    assert pk["before"]["station_week"][2:] == [8, 40] and pk["after"]["station_week"][2:] == [
        1,
        43,
    ]
    assert pk["before"]["station_hour"][2] == pk["after"]["station_hour"][2] == 1
    assert pk["before"]["hour_all"][2:] == [5, 5] and pk["after"]["hour_all"][2:] == [43, 43]
    assert reads["before-hour_all"] == olap.BATCH and reads["after-hour_all"] == olap.RIDES
    assert reads["before-rider"] == reads["after-rider"] == olap.RIDES
    # The cheap hour before the merge came from the min-max index: 1 part of 8 by time, and the
    # primary index skipped none of that part's 5 granules.
    assert cap["before"]["queries"]["hour_all"]["explain"]["Min-Max"] == [1, 8, 5, 40]
    assert cap["after"]["queries"]["hour_all"]["explain"]["Min-Max"] == [1, 1, 43, 43]


def test_keeping_event_time_in_memory_saves_one_granule_of_43(cap: Any) -> None:
    [part] = cap["after"]["parts"]
    keys = [(m[0], m[1]) for m in cap["after"]["marks"][part[0]]]
    assert not olap.keeps_time(keys) and olap.keeps_time(keys, 1.0)
    assert cap["keep_time"]["kept"] == {part[0]: True}
    kept = olap.granules(keys, BOXES["hour_all"], 1.0)
    assert cap["keep_time"]["hour_all"]["explain"]["PrimaryKey"][2:] == [len(kept), 43] == [42, 43]
    rows = sum(cap["after"]["marks"][part[0]][i][2] for i in kept)
    assert cap["reads"]["keep-hour_all"][0] == rows == 341_808


def test_day_partitions_keep_the_hour_to_one_day(cap: Any) -> None:
    rows = week()
    days = Counter(r.event_time // 86_400 for r in rows)
    d = cap["daily"]
    assert d["parts_before"] == 14  # each insert of about a day touched two days
    assert [p[1] for p in d["parts"]] == [days[k] for k in sorted(days)]
    assert [p[0][:8] for p in d["parts"]] == [f"2026120{i}" for i in range(7, 10)] + [
        f"202612{i}" for i in range(10, 14)
    ]
    hour = d["queries"]["hour_all"]
    assert hour["explain"]["Min-Max"][:2] == [1, 7]
    thursday = days[olap.utc("2026-12-10 00:00:00") // 86_400]
    assert cap["reads"]["daily-hour_all"][0] == thursday == 50_031
    week_read = d["queries"]["station_week"]["explain"]["PrimaryKey"]
    assert week_read[2] == 7 and cap["reads"]["daily-station_week"][0] == 57_344
    assert hour["result"][0][0] == cap["after"]["queries"]["hour_all"]["result"][0][0]


def test_a_projection_sorted_by_rider_reads_one_granule(cap: Any) -> None:
    p = cap["projection"]
    assert p["rider"] == cap["after"]["queries"]["rider"]["result"]
    assert p["parts"][:2] == [1, olap.RIDES]
    assert cap["reads"]["projection-rider"][0] == 8_192 < cap["reads"]["after-rider"][0]
    raw_bytes = cap["after"]["parts"][0][5]
    assert 0.8 * raw_bytes < p["parts"][2] < raw_bytes  # about another copy


def test_the_answers_are_the_seeded_rows_counted(cap: Any) -> None:
    rows = week()
    expected = {
        "station_hour": sum(r.station_id == 12 and H0 <= r.event_time <= H1 for r in rows),
        "station_week": sum(r.station_id == 12 for r in rows),
        "hour_all": sum(H0 <= r.event_time <= H1 for r in rows),
        "rider": sum(r.rider_id == 4242 for r in rows),
    }
    for state in ("before", "after"):
        got = {q: cap[state]["queries"][q]["result"][0][0] for q in BOXES}
        assert got == expected, state


def test_the_rollup_holds_partial_rows_until_merged(cap: Any) -> None:
    rows = week()
    keys = Counter((r.station_id, r.event_time // 3600) for r in rows)
    roll = cap["rollup"]
    parts, before, _ = roll["parts_before"]
    assert parts == 8 and before > roll["rows_after"] == len(keys)
    a, b = roll["split"]
    assert a[:2] == b[:2] and a[3] != b[3]  # one station and hour, two parts
    assert a[2] + b[2] == keys[(a[0], olap.utc(a[1]) // 3600)]
    assert roll["keys"][1] == len(keys)
    assert roll["keys"][2] == len({(r.station_id, r.event_time // 86_400) for r in rows})
    for station, hour, rides, riders in roll["read"]:
        here = [
            r
            for r in rows
            if r.station_id == station and r.event_time // 3600 == olap.utc(hour) // 3600
        ]
        assert (rides, riders) == (len(here), len({r.rider_id for r in here}))
    merged, summed, exact = roll["riders_week"]
    assert merged == exact == len({r.rider_id for r in rows if r.station_id == 12}) < summed


def test_replacing_merge_tree_is_right_only_with_final_or_after_a_merge(cap: Any) -> None:
    day = [
        r
        for r in week()
        if olap.utc("2026-12-10 00:00:00") <= r.event_time < olap.utc("2026-12-11 00:00:00")
    ]
    still_open = sum(r.ride_id % 50 == 0 for r in day)
    ended = len(day) - still_open
    s = cap["status"]
    assert s["plain"] == [["ended", ended], ["started", len(day)]]
    assert s["final"] == s["merged"] == [["ended", ended], ["started", still_open]]
    assert s["final_step"] == ["ReplacingSorted 2 → 1"]
    plain, final = cap["reads"]["status-plain"], cap["reads"]["status-final"]
    assert plain[0] == final[0] == len(day) + ended and final[1] > 10 * plain[1]
    # One station's open rides: sorted by station they read 2 granules of 12, sorted by ride all.
    station = s["open_station"]
    open_12 = sum(r.station_id == 12 and r.ride_id % 50 == 0 for r in day)
    assert station["station"]["result"] == station["ride"]["result"] == [[open_12]]
    assert station["station"]["explain"]["PrimaryKey"][2:] == [2, 12]
    assert station["ride"]["explain"]["PrimaryKey"][2:] == [12, 12]
    assert cap["reads"]["open-station"][0] == 16_384 and cap["reads"]["open-ride"][0] == plain[0]
    # FINAL works inside a shard: versions split over two shards are both counted.
    assert s["shards"]["status_spread"] == s["plain"] and s["shards"]["status_keyed"] == s["final"]


def test_small_inserts_hit_the_part_limit(cap: Any) -> None:
    s = cap["small_inserts"]
    assert (s["accepted"], s["parts"], s["delayed"], s["rejected"]) == (20, 20, 10, 1)
    assert s["error"].startswith("Code: 252. DB::Exception: Too many parts (20 ")
    assert "(TOO_MANY_PARTS)" in s["error"]
    assert cap["fixes"] == {
        "ride_events_async": 1,
        "ride_events_batched": 1,
        "ride_events_serial": 30,
        "ride_events_sync": 30,
    }
    # The view's target counts a retry twice unless it keeps its own window.
    assert cap["retry"] == {"plain": 6, "window": 3, "rollup_plain": 6, "rollup_window": 3}


def test_the_cards_file_names_each_step_the_run_executes(cap: Any) -> None:
    steps = capture_a8.steps()
    assert cap["sql"] == {name: ";\n".join(s) + ";" for name, s in steps.items()}
    assert "ORDER BY (station_id, event_time)" in cap["sql"]["schema"]
    assert "index_granularity = 8192" in cap["sql"]["schema"]
    for step in ("schema", "rollup"):
        assert "non_replicated_deduplication_window = 100" in cap["sql"][step]
    assert "ORDER BY (station_id, ride_id)" in cap["sql"]["status"]


@pytest.mark.docker
def test_a_rerun_writes_the_committed_file() -> None:
    assert capture_a8.dump(capture_a8.captured()) == CAPTURE.read_text(encoding="utf-8")
