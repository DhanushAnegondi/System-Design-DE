"""P07 capture (PyIceberg 0.12.0 and delta-rs). Rows are [day, sensor, readings, input_revision];
expected values are the claim sheet's practice and worked answer."""

import json
import os
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p07" / "captured" / "capture.json"

D1, D2, D3 = "2026-07-01", "2026-07-02", "2026-07-03"
BEFORE = [
    [D1, "A", 24, 1],
    [D1, "B", 24, 1],
    [D2, "A", 24, 1],
    [D2, "B", 20, 1],
    [D2, "C", 24, 1],
    [D3, "A", 24, 1],
]
CORRECTED = [[D2, "A", 24, 2], [D2, "B", 24, 2]]
AFTER_FILTER = [*BEFORE[:2], *CORRECTED, BEFORE[5]]


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def size(state: Any) -> tuple[int, int]:
    return len(state["rows"]), sum(r[2] for r in state["rows"])


def test_versions(cap: Any) -> None:
    assert cap["versions"]["pyiceberg"] == "0.12.0"
    assert cap["versions"]["deltalake"].startswith("1.")


def test_practice_scopes(cap: Any) -> None:
    p = cap["practice"]
    assert p["before"]["rows"] == BEFORE
    assert size(p["append"]) == (8, 188)
    assert p["filter"]["rows"] == p["dynamic"]["rows"] == AFTER_FILTER
    assert size(p["filter"]) == (5, 120)
    assert p["table_overwrite"]["rows"] == CORRECTED
    assert size(p["table_overwrite"]) == (2, 48)


def test_empty_correction(cap: Any) -> None:
    e = cap["empty"]
    assert e["dynamic"]["raised"] is None
    assert e["dynamic"]["after"]["rows"] == AFTER_FILTER
    assert e["dynamic"]["after"]["pointer"] == e["dynamic"]["before"]["pointer"]
    for how in ("filter", "delete"):
        assert e[how]["after"]["rows"] == AFTER_FILTER[:4], how
        assert size(e[how]["after"]) == (4, 96)


def test_append_twice_and_filter_twice(cap: Any) -> None:
    rows = cap["append_twice"]["rows"]
    assert Counter(r[1] for r in rows) == {"A": 2, "B": 2}
    first, second = cap["filter_twice"]
    assert first["rows"] == second["rows"] == CORRECTED
    assert first["files"] and not set(first["files"]) & set(second["files"])
    assert first["snapshot_id"] != second["snapshot_id"]


def test_mixed_day_input(cap: Any) -> None:
    m = cap["mixed_day"]
    # without the guard PyIceberg 0.12.0 accepts it and adds a second 07-01 A row
    assert m["unguarded"]["raised"] is None
    assert [r for r in m["unguarded"]["rows"] if r[:2] == [D1, "A"]] == [
        [D1, "A", 24, 1],
        [D1, "A", 99, 2],
    ]
    assert m["guarded"]["result"] == "refused_mixed_day"
    assert m["guarded"]["rows"] == BEFORE


def test_one_pointer_update_and_what_a_reader_saw(cap: Any) -> None:
    s = cap["pointer_swap"]
    assert s["pointer_updates"] == 1
    assert s["rows_just_before_commit"] == BEFORE
    assert s["rows_after_commit"] == AFTER_FILTER
    assert s["pointer_just_before_commit"] == s["old_pointer"] != s["new_pointer"]
    # one call, two snapshots in this case: the day's file is dropped whole, then new data added
    assert s["snapshot_ops"] == ["delete", "append"]


def test_revision_guard(cap: Any) -> None:
    g = cap["guard"]
    assert g["older_unguarded"]["rows"] == [r for r in BEFORE if r[0] == D2]
    assert g["older_guarded"]["result"] == "refused_stale"
    assert g["same_same"]["result"] == "unchanged"
    assert g["same_other"]["result"] == "refused_conflict"
    for case in ("older_guarded", "same_same", "same_other"):
        assert g[case]["rows"] == CORRECTED and g[case]["snapshots_added"] == [], case
    emptied = g["emptied_then_older"]
    assert emptied["after_empty"] == []
    assert emptied["result"] == "written"
    assert emptied["rows"] == [r for r in BEFORE if r[0] == D2]


def test_failure_before_the_catalog_commit(cap: Any) -> None:
    c = cap["crash_before_commit"]
    assert c["rows"] == BEFORE
    assert c["pointer_unchanged"] is True and c["snapshots_added"] == []
    assert len(c["new_files"]) == 1
    assert c["new_files_in_any_snapshot"] == []
    assert c["files_in_snapshots"] > 0


def test_lost_replies(cap: Any) -> None:
    nonempty, empty = cap["lost_reply"]["nonempty"], cap["lost_reply"]["empty"]
    assert nonempty["retry"] == "unchanged"
    assert nonempty["pointer_moved_on_retry"] is False
    assert nonempty["snapshots_added_on_retry"] == []
    assert nonempty["rows_changed_on_retry"] is False
    # an emptied day carries no revision: the retry writes again
    assert empty["retry"] == "written"
    assert empty["pointer_moved_on_retry"] is True
    assert empty["snapshots_added_on_retry"] != []
    assert empty["rows_changed_on_retry"] is False


def test_pruned_view(cap: Any) -> None:
    p = cap["pruned"]
    assert (p["rows"], p["files_without_filter"], p["files_with_day_filter"]) == (300, 30, 1)


def test_delta_predicate_overwrite(cap: Any) -> None:
    d = cap["delta"]
    assert d["before"] == BEFORE
    assert d["once"] == d["twice"] == AFTER_FILTER
    assert d["mixed_day"]["raised"] is not None
    assert d["mixed_day"]["rows"] == AFTER_FILTER


def test_estimate(cap: Any) -> None:
    # 10,000 sensors x 1,440 minutes, 20 bytes each
    assert cap["estimate"] == {
        "readings_a_day": 14_400_000,
        "megabytes_a_day": 288,
        "rows_rewritten_30_days": 432_000_000,
    }
