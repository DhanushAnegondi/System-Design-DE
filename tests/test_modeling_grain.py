"""M2 capture. Per-station expectations are derived here from the generator's rows, not from SQL."""

import importlib.util
import json
import os
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "grain" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def seed() -> Any:
    spec = importlib.util.spec_from_file_location("cm", ROOT / "scripts" / "capture_modeling.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.build_rows()


def station_nights(seed: Any) -> dict[str, list[int]]:
    ids = {v["station_key"]: v["station_id"] for v in seed["dim_station"]}
    out: dict[str, list[int]] = {}
    for r in seed["fct_station_day"]:
        out.setdefault(ids[r["station_key"]], []).append(r["bikes_available"])
    return out


def test_row_counts_and_grain(cap: Any) -> None:
    assert cap["row_counts"] == {
        "fct_ride": 180,
        "fct_station_day": 112,
        "fct_bike_repair": 15,
        "fct_dock_turnaway": 30,
        "station_night_load": 112,
    }
    assert cap["queries"]["grain_check"]["rows"] == []


def test_ride_sample_and_turnaways(cap: Any, seed: Any) -> None:
    first = seed["fct_ride"][0]
    assert cap["queries"]["transaction_sample"]["rows"][0][:1] == [first["ride_id"]]
    rows = cap["queries"]["turnaway_count"]["rows"]
    assert len(rows) == 8
    assert sum(r[1] for r in rows) == 30
    # ST-01 holds TA-001 and TA-002 (same member within a minute) among its attempts.
    assert rows[0][0] == "ST-01"
    assert rows[0][1] == rows[0][2] + 1


def test_averages_and_wrong_sum_per_station(cap: Any, seed: Any) -> None:
    expected = station_nights(seed)
    avg = {r[0]: (r[1], r[2], r[3]) for r in cap["queries"]["snapshot_avg"]["rows"]}
    total = dict(cap["queries"]["snapshot_sum_wrong"]["rows"])
    assert len(expected) == 8 and set(avg) == set(total) == set(expected)
    for station, values in expected.items():
        mean = (Decimal(sum(values)) / len(values)).quantize(Decimal("0.01"), "ROUND_HALF_UP")
        assert avg[station] == (14, 14, str(mean)), station
        assert total[station] == sum(values), station


def test_gaps(cap: Any) -> None:
    gaps = cap["queries"]["snapshot_gaps"]
    assert gaps["expected_pairs"] == 112
    assert gaps["baseline"] == []
    assert gaps["one_night_removed"]["problems"] == [["missing", 20260923, "ST-05"]]
    assert gaps["one_night_removed"]["average"][4][:3] == ["ST-05", 13, 14]
    gone = gaps["station_removed"]
    assert len(gone["problems"]) == 14
    assert {(p[0], p[2]) for p in gone["problems"]} == {("missing", "ST-05")}
    assert gone["average"][4] == ["ST-05", 0, 14, None, None]


def test_duplicate_across_versions(cap: Any) -> None:
    dup = cap["queries"]["snapshot_duplicate"]
    assert dup["same_version"]["sqlstate"] == "23505"
    assert dup["other_version"]["row_count"] == 1
    assert dup["grain_check"]["rows"] == [["fct_station_day", "20260923 ST-02", 2]]


def test_reload_walk(cap: Any, seed: Any) -> None:
    walk = cap["reload"]
    base = next(
        r["bikes_available"]
        for r in seed["fct_station_day"]
        if r["date_key"] == 20260930 and r["station_key"] == 3
    )
    a, b = base, base + 2
    stored = {k: v["stored"] for k, v in walk.items()}
    results = {k: [r[2] for r in v["results"]] for k, v in walk.items()}
    assert stored["rev1"] == stored["rev1_again"] == [[3, a, 1]]
    assert stored["rev2"] == stored["rev1_late"] == stored["rev2_other"] == [[3, b, 2]]
    assert stored["rev3"] == stored["rev2_other_after_rev3"] == [[3, b + 3, 3]]
    assert stored["rev2_other_repeated"] == [[3, b + 3, 3]]
    assert results == {
        "rev1": ["applied"],
        "rev1_again": ["duplicate"],
        "rev2": ["applied"],
        "rev1_late": ["stale"],
        "rev2_other": ["conflict"],
        "rev3": ["applied"],
        "rev2_other_after_rev3": ["stale"],
        "rev2_other_repeated": ["stale"],
    }
    assert walk["rev1_again"]["rejected"] == []
    kept = [[1, a, "stale"], [2, b + 1, "conflict"], [2, b + 1, "stale"]]
    assert walk["rev2_other_after_rev3"]["rejected"] == kept
    assert walk["rev2_other_repeated"]["rejected"] == kept
    for step in walk.values():
        assert step["rows"] == 1 and step["fact"] == [[3, step["stored"][0][1]]]
    assert cap["unconditional_upsert"] == {"before": [[3, b + 3]], "after": [[3, a]]}
    assert cap["reload_baseline_restored"] is True


def test_batch_duplicates(cap: Any) -> None:
    q = cap["queries"]["batch_duplicates"]
    assert q["one_statement"]["sqlstate"] == "21000"
    assert q["count_unchanged"] is True
    assert q["exact_pair"] == {"results": [[1, 6, "applied"]], "rows": 1, "rejected": []}
    pair = q["contradictory_pair"]
    assert pair["rows"] == 0
    assert pair["results"] == [[1, 6, "conflict"], [1, 9, "conflict"]]
    assert [r[2] for r in pair["rejected"]] == ["conflict", "conflict"]


def test_milestones(cap: Any) -> None:
    m = cap["milestones"]
    set_at = "2026-09-20 11:00:00"
    assert m["first"] == {"returned": [["RP-900", set_at]], "result": "set", "stored": set_at}
    for case, result in (
        ("rerun", "duplicate"),
        ("older", "conflict"),
        ("later", "conflict"),
        ("null_time", "missing_time"),
    ):
        assert m[case] == {"returned": [], "result": result, "stored": set_at}, case
    for case, result in (
        ("before_report", "before_report"),
        ("unknown_repair", "missing_repair"),
        ("after_repair", "after_repair"),
    ):
        assert m[case] == {"returned": [], "result": result, "stored": None}, case
    assert m["conflicts"] == [["2026-09-20 10:00:00"], ["2026-09-20 12:00:00"]]


def test_turnaway_load(cap: Any) -> None:
    t = cap["turnaway_load"]
    assert t["rerun"] == {"outcomes": ["duplicate"], "rows": 30, "conflicts": 0}
    assert t["other_content"] == {"outcomes": ["conflict"], "rows": 30, "conflicts": 1}
    assert t["conflict_again"] == t["other_content"]
    assert t["first_row_kept"] is True
    # Two copies of one row are one input; the two different rows are both held.
    assert t["same_batch_rivals"] == {
        "outcomes": ["conflict", "conflict"],
        "rows": 30,
        "conflicts": 2,
    }


def test_same_member_two_versions(cap: Any) -> None:
    assert cap["queries"]["same_member_two_versions"]["rows"] == [[2, 2, 1]]


def test_unequal_windows(cap: Any) -> None:
    base = cap["queries"]["snapshot_avg"]["rows"][1]
    assert base == ["ST-02", 14, 14, "2.64", "37"] or base == ["ST-02", 14, 14, "2.64", 37]
    less = cap["queries"]["snapshot_gaps"]["st02_last_night_removed"]["average"][1]
    assert less[:4] == ["ST-02", 13, 14, "2.54"] and int(less[4]) == 33


def test_disconnects(cap: Any) -> None:
    d = cap["disconnects"]
    assert d["snapshot"] == {
        "after_cut": [[], []],
        "retry": [[1, 6, "applied"]],
        "replay": [[1, 6, "duplicate"]],
        "stored": [[3, 6, 1]],
    }
    assert d["turnaway"] == {
        "after_cut": 30,
        "retry": ["accepted"],
        "replay": ["duplicate"],
        "rows": 31,
    }
    set_at = "2026-09-20 11:00:00"
    assert d["pickup_accept"] == {
        "after_cut": {"stored": None, "conflicts": 0},
        "retry": "set",
        "replay": "duplicate",
        "stored": set_at,
        "conflicts": 0,
    }
    assert d["pickup_conflict"] == {
        "after_cut": {"stored": set_at, "conflicts": 0},
        "retry": "conflict",
        "replay": "conflict",
        "stored": set_at,
        "conflicts": 1,
    }


def test_check_null_gap(cap: Any) -> None:
    q = cap["queries"]["check_null_gap"]
    assert q["original_accepts"]["row_count"] == 1
    assert q["no_pickup"]["sqlstate"] == "23514"
    assert q["before_pickup"]["sqlstate"] == "23514"
    assert q["valid"]["row_count"] == 1


def test_fanout_per_bike(cap: Any, seed: Any) -> None:
    rides: dict[int, list[Any]] = {}
    for r in seed["fct_ride"]:
        rides.setdefault(r["bike_key"], []).append(r)
    repairs: dict[int, int] = {}
    for r in seed["fct_bike_repair"]:
        repairs[r["bike_key"]] = repairs.get(r["bike_key"], 0) + 1
    assert repairs[21] == repairs[23] == 2 and set(rides) - set(repairs)
    rows = {r[0]: r[1:] for r in cap["queries"]["mixed_grain_fanout"]["rows"]}
    assert set(rows) == set(rides)
    for bike, mine in rides.items():
        fares = sum(r["fare_amount"] for r in mine)
        n = repairs.get(bike, 0)
        before_ids = sorted(r["ride_id"] for r in mine)
        joined_ids = sorted(before_ids * n)
        assert rows[bike] == [
            before_ids,
            len(mine),
            str(fares),
            joined_ids or None,
            len(mine) * n,
            str(fares * n) if n else None,
        ], bike
