"""P25 partitioning and bucketing, PostgreSQL 16 and PyIceberg. Expected values typed by hand.

Fixture: rides x000..x299; day = 2026-03-01 + n // 100; rider = r001 + n % 50; fare = 5 + n % 20.
So each day has 100 rides, each rider 6 (2 a day), and sum(fare) = 300 * 5 + 15 * 190 = 4350.
"""

import json
import os
from pathlib import Path
from typing import Any

import mmh3
import pytest

from sdde import pgcapture as pg

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p25" / "captured" / "capture.json"
CARDS = ROOT / "sql" / "patterns" / "p25" / "cards.sql"
DAYS = ["20260301", "20260302", "20260303"]
RANGE = [f"ride_r_{d}" for d in DAYS]
HASH = [f"ride_h_{b}" for b in range(4)]
BOTH = [f"ride_rh_{d}_{b}" for d in DAYS for b in range(4)]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def read(case: Any) -> tuple[list[str], int]:
    return case["leaves"], case["rows"]


def test_engine_and_fixture(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    assert cap["isolation"] == "read committed"
    assert cap["fixture"] == {"rides": 300, "days": 3, "riders": 50, "fare": "4350.00"}


def test_range_by_day(cap: Any) -> None:
    s = cap["layouts"]["range"]
    assert read(s["day"]) == (["ride_r_20260301"], 100)
    assert read(s["rider"]) == (RANGE, 6)


def test_hash_by_rider(cap: Any) -> None:
    s = cap["layouts"]["hash"]
    assert len(s["bucket_of_r007"]) == 1  # asked of satisfies_hash_partition, not of a plan
    assert read(s["rider"]) == ([f"ride_h_{s['bucket_of_r007'][0]}"], 6)
    assert read(s["day"]) == (HASH, 100)


def test_range_then_hash(cap: Any) -> None:
    s = cap["layouts"]["both"]
    b = cap["layouts"]["hash"]["bucket_of_r007"][0]
    assert read(s["day"]) == (BOTH[:4], 100)
    assert read(s["rider"]) == ([f"ride_rh_{d}_{b}" for d in DAYS], 6)
    assert read(s["day_and_rider"]) == ([f"ride_rh_20260301_{b}"], 2)


def test_what_stops_pruning_and_pruning_at_execution(cap: Any) -> None:
    s = cap["layouts"]
    assert read(s["wrapped_day"]) == (RANGE, 100)
    assert read(s["pruning_off"]) == (RANGE, 100)
    assert s["generic_plan"]["subplans_removed"] == 2
    assert read(s["generic_plan"]) == (["ride_r_20260301"], 100)


def test_one_busy_rider_fills_one_bucket(cap: Any) -> None:
    s = cap["skew"]
    assert sum(s["before"].values()) == 300 and sum(s["after"].values()) == 500
    gained = sorted(s["after"][k] - s["before"][k] for k in s["before"])
    assert gained == [0, 0, 0, 200]


def test_unique_keys_must_cover_every_partition_column(cap: Any) -> None:
    s = cap["keys"]
    for name in ("id_only", "nested_without_rider"):
        assert s[name]["sqlstate"] == "0A000", s[name]
        assert "must include all partitioning columns" in s[name]["message"]
    assert "sqlstate" not in s["nested_with_both"]
    assert s["moved_day_rows"] == 2
    assert s["duplicates"] == [["x1", 2]]


def stored(case: Any) -> tuple[int, int, int, list[str]]:
    return case["rides"], case["routes"], case["keys"], case["held"]


def test_key_table_load(cap: Any) -> None:
    s = cap["load"]
    assert stored(s["first"]) == (2, 2, 2, [])
    assert stored(s["again"]) == (2, 2, 2, [])
    assert stored(s["changed_day"]) == (2, 2, 2, ["x1"])
    assert stored(s["changed_payload"]) == (2, 2, 2, ["x1"])
    assert stored(s["same_row_twice"]) == (3, 3, 3, [])  # one new id sent twice
    assert stored(s["two_days_in_one_batch"]) == (3, 3, 3, ["x4"])


def test_load_aborted_between_the_halves(cap: Any) -> None:
    s = cap["load_aborted"]
    assert (s["rides"], s["routes"], s["keys"]) == (0, 0, 0)
    assert s["rerun"] == [2, 2, 2]


@pytest.mark.parametrize(("name", "held"), [("same_row", []), ("other_day", ["x9"])])
def test_second_loader_waits_then_reads_the_winner(cap: Any, name: str, held: list[str]) -> None:
    s = cap["race"][name]
    assert s["waiting"] == "transactionid"
    assert (s["rides"], s["routes"], s["keys"], s["held"]) == (1, 1, 1, held)


def test_overlapping_batches_take_keys_in_one_order(cap: Any) -> None:
    s = cap["race"]["key_order"]
    assert s["second_key_free_while_both_wait"] is True
    assert s["errors"] == []
    assert s["rides"] == 2


def test_correction_rechecks_the_stored_day(cap: Any) -> None:
    s = cap["correction"]
    assert s["after"] == [["x1", "2026-03-02", 1, 1]]  # id, day, rides, routes
    assert "start again" in s["rerun"]["message"]
    assert s["old_file_held"] == ["x1"]
    # a deleted ride keeps its key, and a late correction is held, not written
    assert "hold the correction" in s["after_delete"]["message"]
    assert s["after_delete"]["rides"] == 0


def test_overwriting_only_present_days_keeps_the_old_day(cap: Any) -> None:
    assert cap["replace"]["present_days_empty_batch"] == 100


def test_replace_the_named_day(cap: Any) -> None:
    s = cap["replace"]
    assert s["missing_input"] == {"result": "no input", "rows": 100}
    assert s["empty"] == {"result": "replaced", "rows": 0, "keys": 100, "version": 2}
    assert s["identical_retry"]["result"] == "same"
    assert s["older"] == {"result": "older", "rows": 0, "version": 2}
    assert s["same_version_other_data"] == {"result": "held", "rows": 0, "version": 2}


def test_replayed_rides_stay_out(cap: Any) -> None:
    s = cap["replace"]
    assert s["old_file"]["rows"] == 0 and len(s["old_file"]["held"]) == 0
    assert s["removed_id_on_an_open_day"] == {"written": 0, "held": ["x100"]}
    assert s["new_id_on_the_closed_day"] == {"written": 0, "held": ["n1"]}


def test_replace_refused_or_aborted_changes_nothing(cap: Any) -> None:
    s = cap["replace"]
    assert "stored under another day" in s["other_day_id"]["error"]["message"]
    assert s["other_day_id"]["unchanged"] is True
    assert s["aborted"]["unchanged"] is True
    assert s["aborted"]["rerun"] == "replaced"


def test_two_replaces_wait_on_the_day_lock(cap: Any) -> None:
    s = cap["replace"]["two_at_once"]
    assert s["waiting"] == {"locktype": "advisory", "blocked_by_first": True}
    assert s["results"] == ["replaced", "same"]
    assert (s["rides"], s["routes"]) == (100, 100)


def test_loader_waits_on_the_day_lock_of_a_replace(cap: Any) -> None:
    s = cap["replace"]["loader_during"]
    assert s["waiting"] == {"locktype": "advisory", "blocked_by_first": True}
    assert (s["rides"], s["held"]) == (100, ["n2"])


def test_no_partition_and_default_partition(cap: Any) -> None:
    s = cap["partitions"]
    assert s["no_partition"]["error"]["sqlstate"] == "23514"
    assert s["no_partition"]["rows_after"] == 300
    assert s["default_takes"] == [["n4", "rides_default"]]
    assert s["create_over_default"]["sqlstate"] == "23514"


def test_default_repair(cap: Any) -> None:
    s = cap["repair"]
    old = [["n4", "rides_default"]]
    assert s["aborted"] == {"rows": old, "partition": False}
    assert s["waiting"] == {"locktype": "relation", "blocked_by_first": True}
    assert s["before"] == old
    assert s["after"] == [["n4", "rides_20260304"], ["n5", "rides_20260304"]]
    assert s["second_run"] == {"moved": 0, "rows": 2}
    assert "is not the partition" in s["impostor"]["message"]


def test_job_creates_days_from_the_calendar(cap: Any) -> None:
    s = cap["job"]
    want = [f"rides_202603{d:02d}" for d in range(1, 12)]  # 3 existed, 03-04 to 03-11 new
    assert (s["first"], s["second"]) == (8, 0)
    assert s["partitions"] == want
    assert s["empty_day_bound"] == "FOR VALUES FROM ('2026-03-06') TO ('2026-03-07')"
    assert s["routed_to"] == [["n6", "rides_20260306"]]
    assert s["two_sessions"] == {
        "waiting": {"locktype": "advisory", "blocked_by_first": True},
        "created": [8, 0],
    }
    assert "is not the partition" in s["impostor"]["message"]


def test_detach_refusals_and_success(cap: Any) -> None:
    s = cap["detach"]
    assert s["in_transaction"]["sqlstate"] == "25001"
    assert "default partition exists" in s["with_default"]["message"]
    assert s["plain_concurrent"] == "detached"


@pytest.mark.parametrize("start", ["attached", "detach pending", "detached", "gone"])
def test_retention_converges_from_every_state(cap: Any, start: str) -> None:
    s = cap["detach"]["restarts"][start]
    assert (s["found"], s["end"], s["routes"]) == (start, "gone", 0)


def test_route_rows_stay_while_their_rides_do(cap: Any) -> None:
    s = cap["detach"]
    assert s["refused"] == {"found": "attached", "end": "attached", "routes": 100}
    assert s["routes_while_pending"] == 100
    assert s["routes_of_rides_in_default"] == 1


WAITED = {"locktype": "advisory", "blocked_by_first": True}


def test_a_retired_day_takes_no_new_write(cap: Any) -> None:
    s = cap["retired"]
    # an id never seen before, a default partition ready to catch it
    assert s["unseen_id"] == {"held": ["n9"], "written": [0, 0, 0], "default_rows": 0}
    assert "retired" in s["correction"]["message"] and s["correction"]["unchanged"] is True
    assert s["replace"] == {"result": "retired", "rows": 100}


def test_closing_a_day_and_loading_it_share_the_day_lock(cap: Any) -> None:
    s = cap["retired"]
    assert s["close_waits_for_load"] == {"waiting": WAITED, "rides": 1, "keep_from": "2026-03-02"}
    assert s["load_waits_for_close"] == {"waiting": WAITED, "rides": 0, "held": ["n8"]}


def test_old_file_after_retention_writes_nothing(cap: Any) -> None:
    assert cap["detach"]["replay_after_drop"] == {"written": 0, "held": []}


def test_vertical_split_buffers(cap: Any) -> None:
    inline, large = cap["split"]["inline"], cap["split"]["out_of_line"]
    assert inline["toast_bytes"] == 0 and inline["wide_buffers"] > 5 * inline["core_buffers"]
    assert large["toast_bytes"] > 1_000_000
    assert large["wide_buffers"] <= 2 * large["core_buffers"]
    assert inline["sum"] == large["sum"] == "4350.00"


def test_cards_ran_exactly_as_the_file_holds_them(cap: Any) -> None:
    held = pg.steps(CARDS)
    assert len(held) == 17
    assert not any("\nBEGIN;" in "\n" + text for text in held.values())  # isolation is pinned
    assert sorted(cap["cards"]) == sorted(held)
    for name, text in held.items():
        assert cap["cards"][name]["sql"] == text, name


# --- PyIceberg ------------------------------------------------------------------------------------

BUCKET = (mmh3.hash(b"r007") & 0x7FFFFFFF) % 4  # the Iceberg spec's bucket[4], not PyIceberg's code
ROWS = {"all": 300, "rider": 6, "day": 100, "day_and_rider": 2}


@pytest.mark.parametrize("table", ["metrics_on", "metrics_off"])
def test_iceberg_plans_only_matching_partitions(cap: Any, table: str) -> None:
    assert BUCKET == 1
    s = cap["iceberg"][table]
    first, second = s["after_first_append"], s["after_second_append"]
    for name, files in {"all": 12, "rider": 3, "day": 4, "day_and_rider": 1}.items():
        assert (len(first[name]["files"]), first[name]["rows"]) == (files, ROWS[name]), name
        assert (len(second[name]["files"]), second[name]["rows"]) == (2 * files, 2 * ROWS[name])
    for state in (first, second):
        assert {f["bucket"] for f in state["rider"]["files"]} == {BUCKET}
        assert {f["bucket"] for f in state["day_and_rider"]["files"]} == {BUCKET}
        assert {f["day"] for f in state["day"]["files"]} == {"2026-03-01"}


def test_iceberg_metrics_were_really_off(cap: Any) -> None:
    on = cap["iceberg"]["metrics_on"]["after_first_append"]["all"]["files"]
    off = cap["iceberg"]["metrics_off"]["after_first_append"]["all"]["files"]
    assert len(on) == len(off) == 12
    assert all(f["bounds"] > 0 for f in on) and all(f["bounds"] == 0 for f in off)


def test_iceberg_control_without_partitions_cannot_prune(cap: Any) -> None:
    s = cap["iceberg"]["flat_metrics_off"]["after_first_append"]
    for name, rows in ROWS.items():
        assert (len(s[name]["files"]), s[name]["rows"]) == (1, rows), name
