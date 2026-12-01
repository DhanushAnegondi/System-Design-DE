"""M4 capture. Practice rows come from the claim sheet's worked answer; the seeded expectations are
derived here by hand from the seed rule: 20 stations; batch 1 (06-01) creates them; batch 2 (07-01)
raises capacity for 1-10 and renames 11-20; batch 3 (08-01) moves zone for 1-5 and the depot for
6-20; ride i (0..199) is at station i % 20 + 1, (i * 7) % 90 days after 06-02."""

import json
import os
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "modeling" / "scd" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def row(start: str, end: str, name: str, capacity: int, zone: str) -> list[Any]:
    return [start, end, name, capacity, zone]


PRACTICE = [
    row("2026-06-01", "2026-07-10", "Pier One", 20, "Harbor"),
    row("2026-07-10", "2026-07-20", "Pier One", 20, "Old Town"),
    row("2026-07-20", "open", "Pier One", 24, "Old Town"),
]


def short(rows: list[Any]) -> list[Any]:
    """A row is [from, to, name, capacity, zone, depot, previous, opened, current, active]."""
    return [r[:5] for r in rows]


def test_server_and_practice(cap: Any) -> None:
    assert cap["server_version"].startswith("16.")
    p = cap["practice"]
    assert [p["outcomes"][k] for k in ("v1", "v2", "v3", "v4", "resend_v2", "resend_v4")] == [
        "applied",
        "applied",
        "applied",
        "applied",
        "stale",
        "duplicate",
    ]
    assert short(p["rows"]) == PRACTICE
    # opening date, is_current, is_active on every version
    assert [r[7:] for r in p["rows"]] == [
        ["2026-06-01", False, True],
        ["2026-06-01", False, True],
        ["2026-06-01", True, True],
    ]


def test_practice_rides_have_one_key_each_and_regroup(cap: Any) -> None:
    p = cap["practice"]
    assert p["keys_per_ride"] == [[f"P-{n}", 1] for n in range(1, 6)]
    assert [r[1] for r in p["rides"]] == ["Harbor", "Harbor", "Old Town", "Old Town", "Old Town"]
    assert p["by_zone_at_ride"] == [["Harbor", 2], ["Old Town", 3]]
    assert p["by_current_zone"] == [["Old Town", 5]]
    assert p["boundary_ride_versions"] == [["2026-07-10"]]
    types = cap["zone_types"]
    assert types["type1_overwrite"] == [["Old Town", 5]]
    assert types["type2_at_ride_time"] == [["Harbor", 2], ["Old Town", 3]]
    assert types["type3_current"] == [["Old Town", 5]]
    assert types["type3_previous"] == [["Harbor", 5]]


def test_two_layouts(cap: Any) -> None:
    layouts = cap["layouts"]
    assert layouts["current"] == [["S1", "Pier One", 24, "Old Town"]]
    assert layouts["history"] == [
        ["S1", "2026-06-01", "2026-07-10", 20, "Harbor"],
        ["S1", "2026-07-10", "2026-07-20", 20, "Old Town"],
    ]
    assert layouts["versioned_with_current"] == [
        ["S1", "2026-06-01", "Harbor", "Old Town"],
        ["S1", "2026-07-10", "Old Town", "Old Town"],
        ["S1", "2026-07-20", "Old Town", "Old Town"],
    ]


def test_depot_keeps_the_predecessor(cap: Any) -> None:
    depot = cap["depot"]
    # [valid_from, depot, previous] per version
    assert depot["a_to_b"] == [["2026-06-01", "Depot B", "Depot A"]]
    assert depot["capacity_only"] == [
        ["2026-06-01", "Depot B", "Depot A"],
        ["2026-07-10", "Depot B", "Depot A"],
    ]
    assert depot["b_to_c"] == [
        ["2026-06-01", "Depot C", "Depot B"],
        ["2026-07-10", "Depot C", "Depot B"],
    ]


def test_conflict_and_batch_rules(cap: Any) -> None:
    c = cap["conflict"]
    assert c["outcome"] == "conflict"
    assert short(c["rows"]) == [row("2026-06-01", "open", "Quay", 12, "Harbor")]
    resend = cap["lost_reply"]
    assert resend["retry"]["status"] == "stored"
    assert resend["retry"]["outcomes"] == [[1, "R1", "applied"]]
    assert resend["unchanged"] is True and resend["rows_before"] > 0
    assert cap["batch_rules"] == {
        "same_id_other_content": "batch_rejected",
        "two_inputs_one_station": "batch_rejected",
        "unchanged": True,
    }


def test_late_changes_are_held(cap: Any) -> None:
    late = cap["late"]
    by_time = late["effective_time"]
    assert by_time["outcome"] == "late_change"
    assert by_time["held"] == [["L1", 3, "late_change"]]
    assert by_time["source_version"] == 2 and len(by_time["rows"]) == 2
    ride = late["loaded_ride"]
    assert ride["ride_loaded"] == [["L2-ride", 1]]
    assert ride["versioning_change"] == "late_change"
    assert ride["source_version"] == 1 and len(ride["rows"]) == 1
    # a type 1 only change at the same time does not move a version boundary
    assert ride["name_change"] == "applied"
    assert short(ride["rows_after_name"]) == [row("2026-06-01", "open", "Lock Gate", 12, "Harbor")]


def test_delete_then_older_upsert(cap: Any) -> None:
    d = cap["delete"]
    assert d["outcomes"] == ["applied", "stale"]
    assert [[r[0], r[1], r[8], r[9]] for r in d["rows"]] == [
        ["2026-06-01", "2026-07-05", False, True],
        ["2026-07-05", "open", True, False],
    ]
    assert d["ride_after_delete"] == [["D1-ride", "inactive"]]


def test_crash_between_merge_and_insert(cap: Any) -> None:
    c = cap["crash"]
    assert short(c["seen_after_crash"]) == [row("2026-06-01", "open", "Mill", 16, "Harbor")]
    assert c["seen_source_version"] == 1 and c["batch_recorded"] == 0
    assert c["rerun"] == "applied"
    assert [r[:2] for r in c["rows_after_rerun"]] == [
        ["2026-06-01", "2026-07-10"],
        ["2026-07-10", "open"],
    ]


def test_fixed_attribute_is_held(cap: Any) -> None:
    f = cap["fixed"]
    assert f["outcome"] == "applied"
    assert [[r[2], r[7]] for r in f["rows"]] == [["North Dock 2", "2026-06-01"]]
    assert f["held"] == [["F1", 2, "fixed_attribute"]]


def test_constraints_and_gaps(cap: Any) -> None:
    c = cap["constraints"]
    assert c["second_current"] == {"sqlstate": "23505", "constraint": "dim_station_one_current"}
    assert c["overlap"] == {"sqlstate": "23P01", "constraint": "dim_station_no_overlap"}
    assert c["gaps"] == []
    assert c["planted_gap"] == [["S1", "2026-07-09", "2026-07-10"]]
    assert c["rows_checked"] > 0


def test_ride_matching(cap: Any) -> None:
    r = cap["ride_match"]
    assert r["unmatched"] == [["U-ride", "unmatched"]]
    bad = r["malformed"]
    assert bad["keys_per_ride"] == [["A-none", 0], ["B-two", 2]]
    assert bad["inner_join_rows"] == bad["staged_rides"] == 2  # the totals cancel out
    assert bad["load"] == "multiple_matches" and bad["facts_written"] == 0


def test_shared_lock_orders_the_two_loads(cap: Any) -> None:
    lock = cap["lock"]
    for case in ("dimension_first", "ride_first"):
        assert lock[case]["waited_on"] == ["Lock", "advisory"], case
    assert lock["dimension_first"]["dimension"] == "applied"
    assert lock["dimension_first"]["ride_zone"] == "Old Town"
    assert lock["ride_first"]["ride_zone"] == "Harbor"
    assert lock["ride_first"]["dimension"] == "late_change"


def test_seeded_versions_and_rides_per_key(cap: Any) -> None:
    s = cap["seeded"]
    assert s["outcomes"] == [["seed-1", "applied", 20], ["seed-2", "applied", 20],
                             ["seed-3", "applied", 20]]  # fmt: skip
    starts = {
        n: ["2026-06-01", "2026-07-01", "2026-08-01"][: 3 if n <= 5 else 2 if n <= 10 else 1]
        for n in range(1, 21)
    }
    versions: dict[str, list[str]] = {}
    for station, start, depot, previous in s["versions"]:
        versions.setdefault(station, []).append(start)
        n = int(station[3:])
        assert (depot, previous) == (
            ("Quay depot", None) if n <= 5 else ("Hill depot", "Quay depot")
        ), station
    assert versions == {f"ST-{n:02d}": starts[n] for n in range(1, 21)}
    assert len(s["rides"]) == 200
    for ride_id, station, version_start in s["rides"]:
        i = int(ride_id[2:])
        n = i % 20 + 1
        day = date(2026, 6, 2) + timedelta(days=(i * 7) % 90)
        expected = max(v for v in starts[n] if date.fromisoformat(v) <= day)
        assert (station, version_start) == (f"ST-{n:02d}", expected), ride_id
