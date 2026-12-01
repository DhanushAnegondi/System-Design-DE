"""A7 small files and compaction on delta-rs. Expected values typed by hand.

Fixture: rides(ride_id, ride_day, fare) partitioned by ride_day; 3 days, 10 appends a day of
10 rows.
The tenth append of 2026-03-01 repeats the first, so 300 rows and 290 distinct ride_id.
"""

import json
import os
from pathlib import Path
from typing import Any, cast

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "a7" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_small_appends_make_files(cap: Any) -> None:
    c1 = cap["c1"]
    assert cap["deltalake"] == "1.7.0"
    assert c1["live_files"] == 30
    assert c1["files_per_day"] == {"2026-03-01": 10, "2026-03-02": 10, "2026-03-03": 10}
    assert (c1["rows"], c1["distinct_ride_ids"], c1["version"]) == (300, 290, 29)
    assert c1["disk_bytes"] == c1["live_bytes"]


def test_one_write_makes_one_file_a_day(cap: Any) -> None:
    c2 = cap["c2"]
    assert c2["live_files"] == 3
    assert c2["live_bytes"] < cap["c1"]["live_bytes"]
    assert cap["c2b"] == {"day": "2026-03-01", "small_appends": 10, "written_once": 1}


def test_compaction_keeps_rows_and_adds_bytes(cap: Any) -> None:
    c3 = cap["c3"]
    assert c3["live_files"] == 3
    assert (c3["metrics"]["numFilesRemoved"], c3["metrics"]["numFilesAdded"]) == (30, 3)
    assert c3["disk_bytes"] > cap["c1"]["disk_bytes"]
    assert c3["rows_equal_before"] is True
    assert (c3["rows"], c3["distinct_ride_ids"]) == (300, 290)
    assert c3["data_change_flags"] == [False]


def test_old_version_and_second_run(cap: Any) -> None:
    assert cap["c4"] == {"version": 29, "rows": 300, "rows_equal_original": True}
    c5 = cap["c5"]
    assert (c5["numFilesAdded"], c5["numFilesRemoved"]) == (0, 0)


def test_vacuum(cap: Any) -> None:
    c6 = cap["c6"]
    assert c6["default_dry_run"] == []
    assert c6["removed_files"] == 30
    assert c6["removed_are_the_unreferenced"] is True
    assert c6["current_rows_equal"] is True
    assert c6["disk_bytes_after"] < c6["disk_bytes_before"]
    assert c6["old_version_error"]["needs_removed_path"] is True


def test_stale_handles(cap: Any) -> None:
    for name in ("c7a", "c7b", "c7c"):
        case = cap[name]
        assert case["stale_handle_version"] < case["table_version_before_stale_call"], name
        assert case["outcome"] in ("committed", "failed"), name
        assert (case["error"] is None) == (case["outcome"] == "committed"), name
        assert case["rows_as_expected"] is True, name
    assert cap["c7a"]["rows"] == 310  # 300 and the 10 appended rows
    assert cap["c7b"]["rows"] == 300
    assert cap["c7c"]["rows"] == 299


def test_leftover_empty_day_and_one_more_append(cap: Any) -> None:
    c8 = cap["c8"]
    assert c8["second_compaction"] == cap["c7b"]["outcome"]
    # one rewritten file for each of the 3 days, none of them in any commit
    assert (c8["new_data_files"], c8["new_unreferenced_files"]) == (3, 3)
    assert cap["c9"] == {"numFilesAdded": 0, "numFilesRemoved": 0, "version_unchanged": True}
    c10 = cap["c10"]
    assert (c10["numFilesRemoved"], c10["numFilesAdded"]) == (2, 1)
    assert c10["rows_rewritten"] == 110


def test_printed_code(cap: Any) -> None:
    assert cap["printed"]["output"].splitlines() == ["30", "3", "0"]
    assert "enforce_retention_duration" not in cap["printed"]["code"]


def _stable(c: Any) -> Any:
    """Compacted output sizes vary by a few bytes between runs (row order in the merged file)."""
    if isinstance(c, dict):
        found = cast("dict[str, Any]", c)
        return {
            k: _stable(v)
            for k, v in found.items()
            if k not in ("disk_bytes_before", "disk_bytes_after", "bytes_rewritten")
            and not (k in ("disk_bytes", "live_bytes") and "metrics" in found)
        }
    return c


def test_rerun_gives_the_same_output(cap: Any) -> None:
    if "SDDE_CAPTURE" in os.environ:
        pytest.skip("a mutant file is under test")
    import importlib.util

    spec = importlib.util.spec_from_file_location("capture_a7", ROOT / "scripts" / "capture_a7.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert _stable(json.loads(json.dumps(module.capture()))) == _stable(cap)
