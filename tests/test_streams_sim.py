"""Simulated Snowflake streams and tasks (cdc.md, m4-streams.md). Not run on Snowflake.

Expected rows are the claim sheets' practice answers, typed by hand. Reads the committed output
(SDDE_CAPTURE points at a mutant copy).
Orders: current is [id, status, amount, source_version], history [id, status, amount, from, to].
Stream records are [id, status, amount, METADATA$ACTION, METADATA$ISUPDATE].
Stations: [valid_from, valid_to, name, capacity, zone, is_active].
"""

import importlib
import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest

from sdde import streamsim as ss

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
simulate_streams = importlib.import_module("simulate_streams")
OUTPUT = ROOT / "data" / "cdc" / "streams" / "simulated.json"

INITIAL = [
    [4821, "new", 30, "INSERT", False],
    [4822, "new", 18, "INSERT", False],
    [4823, "new", 45, "INSERT", False],
]
HISTORY_2 = [
    [4821, "new", 30, "09:00", "09:10"],
    [4821, "refunded", 30, "09:10", None],
    [4822, "new", 18, "09:00", "09:20"],
    [4823, "new", 45, "09:00", None],
    [4824, "paid", 12, "09:15", None],
]
CURRENT_2 = [[4821, "refunded", 30, 3], [4823, "new", 45, 1], [4824, "paid", 12, 2]]
CURRENT_3 = [[4821, "refunded", 30, 3], [4823, "shipped", 45, 3], [4824, "paid", 12, 2]]
HISTORY_3 = [
    *HISTORY_2[:3],
    [4823, "new", 45, "09:00", "09:32"],
    [4823, "shipped", 45, "09:32", None],
    HISTORY_2[4],
]


@pytest.fixture(scope="module")
def sim() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", OUTPUT)).read_text(encoding="utf-8"))


def test_says_it_is_simulated(sim: Any) -> None:
    assert sim["simulated"] is True
    assert sim["label"] == (
        "Simulation of the behaviour in Snowflake's documentation. Not run on Snowflake."
    )
    assert len(sim["not_modelled"]) > 0


def test_committed_output_matches_the_code(sim: Any) -> None:
    assert json.loads(json.dumps(simulate_streams.build())) == sim


def test_initial_rows_until_first_consumption(sim: Any) -> None:
    run1 = sim["orders"]["run1"]
    assert run1["first_select"] == run1["second_select"] == INITIAL
    assert run1["after"]["stream"] == []
    assert run1["after"]["current"] == [
        [4821, "new", 30, 1],
        [4822, "new", 18, 1],
        [4823, "new", 45, 1],
    ]


def test_run_two_net_records_and_targets(sim: Any) -> None:
    run2 = sim["orders"]["run2"]
    assert run2["stream"] == [
        [4821, "new", 30, "DELETE", True],
        [4821, "refunded", 30, "INSERT", True],
        [4822, "new", 18, "DELETE", False],
        [4824, "paid", 12, "INSERT", False],
    ]
    assert run2["after"]["current"] == CURRENT_2
    assert run2["after"]["history"] == HISTORY_2


def test_failed_run_keeps_offset_and_targets(sim: Any) -> None:
    failed = sim["orders"]["run3_failed"]
    assert failed["after"]["current"] == CURRENT_2
    assert failed["after"]["history"] == HISTORY_2
    assert failed["after"]["stream"] == [
        [4823, "new", 45, "DELETE", True],
        [4823, "paid", 45, "INSERT", True],
    ]


def test_next_run_nets_the_newer_change(sim: Any) -> None:
    run3 = sim["orders"]["run3"]
    assert run3["stream"] == [
        [4823, "new", 45, "DELETE", True],
        [4823, "shipped", 45, "INSERT", True],
    ]
    assert run3["after"]["current"] == CURRENT_3
    assert run3["after"]["history"] == HISTORY_3
    again = sim["orders"]["rerun_empty"]
    assert again["stream"] == []
    assert (again["after"]["current"], again["after"]["history"]) == (CURRENT_3, HISTORY_3)


def test_filtered_dml_consumes_everything(sim: Any) -> None:
    f = sim["orders"]["filtered_dml"]
    assert len(f["before"]) == 1
    assert (f["rows_written"], f["after"]) == (0, [])


def test_delete_then_reinsert(sim: Any) -> None:
    e = sim["orders"]["delete_reinsert"]
    assert e["stream"] == [
        [4821, "new", 30, "DELETE", False],
        [4821, "new", 30, "INSERT", False],
    ]
    assert e["after"]["current"] == [[4821, "new", 30, 1]]
    # The deletion is not recorded and equal status and amount add no version.
    assert e["after"]["history"] == [[4821, "new", 30, "09:00", None]]


def test_a_to_b_to_a(sim: Any) -> None:
    e = sim["orders"]["a_b_a"]
    assert e["stream"] == [[4821, "new", 30, "DELETE", True], [4821, "new", 30, "INSERT", True]]
    assert e["after"]["current"] == [[4821, "new", 30, 3]]
    assert e["after"]["history"] == [[4821, "new", 30, "09:00", None]]


def test_duplicate_source_key_stops_the_run(sim: Any) -> None:
    d = sim["orders"]["duplicate_key"]
    assert "4821" in d["error"]
    assert d["after"]["current"] == [] and len(d["after"]["stream"]) == 2


def test_change_log_shape(sim: Any) -> None:
    """[id, status, source_version, is_deleted] after each batch."""
    b = sim["change_log"]["marked"]
    assert [step["rows"] for step in b["runs"]] == [
        [[4821, "refunded", 3, False], [4822, "new", 1, False]],
        [[4821, "refunded", 3, False], [4822, "new", 2, True]],
        [[4821, "refunded", 3, False], [4822, "new", 2, True]],
    ]
    # With a real DELETE the older change brings 4822 back.
    assert sim["change_log"]["hard_delete"]["runs"][2]["rows"] == [
        [4821, "refunded", 3, False],
        [4822, "paid", 1, False],
    ]
    assert sim["change_log"]["unseen_delete"]["rows"] == [[4830, "new", 4, True]]


def test_change_log_ties(sim: Any) -> None:
    t = sim["change_log"]["tie_in_batch"]
    assert t["error"] and t["rows"] == [[4821, "new", 1, False]]
    later = sim["change_log"]["tie_later"]
    assert later["error"] is None
    assert later["rows"] == [[4821, "paid", 2, False]]
    assert later["conflicts_in_log"] == [[4821, 2]]


ONCE_AFTER_TWO = [
    ["06-01", "07-15", "Pier One", 20, "Harbor", True],
    ["07-15", "07-20", "Pier One", 20, "Old Town", True],
    ["07-20", None, "Pier One", 24, "Old Town", True],
]
EVERY_CHANGE = [
    ["06-01", "07-10", "Pier One", 20, "Harbor", True],
    ["07-10", "07-20", "Pier One", 20, "Old Town", True],
    ["07-20", None, "Pier One", 24, "Old Town", True],
]
ONE = [["06-01", None, "Pier 1", 20, "Harbor", True]]


def test_station_mirror_dates_the_zone_late(sim: Any) -> None:
    m = sim["scd"]["mirror"]
    assert m["versions"] == ONCE_AFTER_TWO
    assert m["rides_by_zone"] == {"Harbor": 4, "Old Town": 1}
    assert m["held"] == []


def test_station_log_and_run_after_each_keep_the_date(sim: Any) -> None:
    for name in ("log", "mirror_after_each"):
        assert sim["scd"][name]["versions"] == EVERY_CHANGE, name
        assert sim["scd"][name]["rides_by_zone"] == {"Harbor": 2, "Old Town": 3}, name
        assert sim["scd"][name]["held"] == [], name


def test_station_zone_there_and_back(sim: Any) -> None:
    back = sim["scd"]["there_and_back"]
    assert back["mirror"]["versions"] == ONE
    assert back["log"]["versions"] == [
        ["06-01", "07-10", "Pier 1", 20, "Harbor", True],
        ["07-10", "07-15", "Pier 1", 20, "Old Town", True],
        ["07-15", None, "Pier 1", 20, "Harbor", True],
    ]


def test_station_refusals(sim: Any) -> None:
    s = sim["scd"]
    # [source_version, reason]
    assert s["stale"]["versions"] == s["mirror"]["versions"] and s["stale"]["held"] == []
    assert s["conflict"]["held"] == [[4, "conflict"]]
    assert s["conflict"]["versions"] == s["mirror"]["versions"]
    assert s["late"]["held"] == [[5, "late_change"]]
    assert s["late"]["versions"] == s["mirror"]["versions"]
    assert s["late"]["stored_version"] == 4
    assert s["hard_delete"]["held"] == [[1, "hard_delete"]]
    assert s["hard_delete"]["versions"] == ONE


def test_station_soft_delete_and_retry(sim: Any) -> None:
    s = sim["scd"]
    assert s["soft_delete"]["versions"] == [
        ["06-01", "07-10", "Pier 1", 20, "Harbor", True],
        ["07-10", None, "Pier 1", 20, "Harbor", False],
    ]
    assert s["failure"]["after_failure"] == ONE
    assert len(s["failure"]["stream_after_failure"]) == 2
    # v4 arrived before the retry, so the retry nets v1 to v4 and the zone is dated 07-20.
    assert s["failure"]["after_retry"] == [
        ["06-01", "07-20", "Pier One", 20, "Harbor", True],
        ["07-20", None, "Pier One", 24, "Old Town", True],
    ]
    assert s["failure"]["after_empty_rerun"] == s["failure"]["after_retry"]


# Batch 5 review fixes. Expected values derived by hand from the SQL the pages show.


def record(order_id: Any, action: str, status: str = "new", at: str = "09:00") -> dict[str, Any]:
    return {
        "order_id": order_id,
        "status": status,
        "amount": 30,
        "source_version": 1,
        "changed_at": at,
        "METADATA$ACTION": action,
    }


def empty_targets() -> dict[str, Any]:
    return {"current": {}, "history": [], "rejected": []}


def test_the_guard_reads_the_stream_not_the_live_table() -> None:
    for bad in (
        [record(4821, "INSERT"), record(4821, "INSERT", "paid")],
        [record(4821, "DELETE"), record(4821, "DELETE", "paid")],
        [record(None, "INSERT")],
    ):
        targets = empty_targets()
        with pytest.raises(ss.ProcedureError):
            ss.apply_orders(bad, targets, "09:20", fail=False)
        assert targets == empty_targets()
    # One DELETE and one INSERT for an id is an ordinary update.
    targets = empty_targets()
    ss.apply_orders(
        [record(4821, "DELETE"), record(4821, "INSERT", "paid", "09:05")],
        targets,
        "09:20",
        fail=False,
    )
    assert targets["current"][4821]["status"] == "paid"


def test_a_late_reinsert_is_refused_by_history_and_kept(sim: Any) -> None:
    # 4822 closed at 09:20 by the run; an insert stamped 09:15 arrives afterwards.
    late = sim["orders"]["late_reinsert"]
    assert late["after"]["current"] == [[4822, "new", 18, 1]]
    assert late["after"]["history"] == [[4822, "new", 18, "09:00", "09:20"]]
    assert late["after"]["rejected"] == [[4822, "new", 18, "09:15"]]
    assert late["after"]["stream"] == []


@pytest.mark.parametrize("stamp", ["08:59", "09:00", None])
def test_a_status_change_not_after_the_open_version_is_refused(stamp: str | None) -> None:
    targets = empty_targets()
    ss.apply_orders([record(4821, "INSERT")], targets, "09:00", fail=False)
    ss.apply_orders(
        [record(4821, "DELETE"), record(4821, "INSERT", "paid", stamp)],  # type: ignore[arg-type]
        targets,
        "09:20",
        fail=False,
    )
    assert [(h["status"], h["valid_from"], h["valid_to"]) for h in targets["history"]] == [
        ("new", "09:00", None)
    ]
    assert [r["status"] for r in targets["rejected"]] == ["paid"]


def change(position: int, op: str, order_id: int, status: str = "new") -> dict[str, Any]:
    return {"log_position": position, "op": op, "order_id": order_id, "status": status}


def mirrored(*batches: list[dict[str, Any]]) -> tuple[dict[int, str], dict[int, int]]:
    targets: dict[str, Any] = {"mirror": {}, "versions": {}}
    for batch in batches:
        ss.apply_mirror(batch, targets)
    return {k: v["status"] for k, v in targets["mirror"].items()}, targets["versions"]


def test_mirror_task_deletes_the_row_and_keeps_its_position() -> None:
    insert, paid, gone = (
        change(10, "insert", 4822),
        change(20, "update", 4822, "paid"),
        change(30, "delete", 4822),
    )
    assert mirrored([insert], [paid]) == ({4822: "paid"}, {4822: 20})
    assert mirrored([insert], [gone]) == ({}, {4822: 30})
    # Files out of order: the delete loads first, the older changes later. Nothing comes back.
    assert mirrored([gone], [insert, paid]) == ({}, {4822: 30})
    # A resent file changes nothing.
    assert mirrored([insert, paid], [insert, paid]) == ({4822: "paid"}, {4822: 20})
    # A delete of an order never seen still stores its position.
    assert mirrored([change(5, "delete", 4830)], [change(4, "insert", 4830)]) == ({}, {4830: 5})


def test_station_guard_rejects_two_records_of_one_action() -> None:
    targets: dict[str, Any] = {"dim": [], "state": {}, "held": []}
    twice = [simulate_streams.V1 | {"METADATA$ACTION": "INSERT"}] * 2
    with pytest.raises(ss.ProcedureError):
        ss.apply_stations(twice, targets, "06-02")
    assert targets == {"dim": [], "state": {}, "held": []}


def test_station_log_files_out_of_order_wait_for_the_gap(sim: Any) -> None:
    run = sim["scd"]["out_of_order"]
    # v3 loads alone: it waits and the station still has version 1.
    assert run["first"]["versions"] == ONE
    assert run["first"]["pending"] == [3]
    assert run["first"]["gap"] == [2]
    # v2 arrives: 2 then 3 apply, and the move keeps its date.
    assert run["second"]["versions"] == [
        ["06-01", "07-10", "Pier One", 20, "Harbor", True],
        ["07-10", None, "Pier One", 20, "Old Town", True],
    ]
    assert (run["second"]["pending"], run["second"]["gap"], run["second"]["held"]) == ([], [], [])
    assert run["second"]["stored_version"] == 3


def test_station_log_duplicates_conflicts_and_deletes(sim: Any) -> None:
    s = sim["scd"]
    assert s["log_resend"]["versions"] == EVERY_CHANGE
    assert s["log_resend"]["held"] == [] and s["log_resend"]["pending"] == []
    assert s["log_conflict"]["held"] == [[2, "conflict"]]
    assert s["log_conflict"]["stored_version"] == 2
    # Each log record is an INSERT; the delete is read from the event's own operation.
    assert s["log_delete"]["held"] == [[2, "hard_delete"]]
    assert s["log_delete"]["versions"] == ONE


def test_a_held_event_keeps_later_versions_waiting() -> None:
    v1, v2, v3 = simulate_streams.V1, simulate_streams.V2, simulate_streams.V3
    targets: dict[str, Any] = {"dim": [], "state": {}, "held": [], "pending": {}}
    ss.apply_station_log([v1 | {"op": "upsert"}], targets, "06-02")
    # A delete event as version 2 is held, so version 3 has nothing to follow.
    ss.apply_station_log([v2 | {"op": "delete"}, v3 | {"op": "upsert"}], targets, "07-16")
    assert [h["reason"] for h in targets["held"]] == ["hard_delete"]
    assert sorted(targets["pending"]) == [("S1", 3)] and targets["gap"] == [2]
    assert targets["state"]["S1"]["source_version"] == 1 and len(targets["dim"]) == 1
