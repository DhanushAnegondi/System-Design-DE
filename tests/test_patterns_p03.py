"""P03 readiness markers and triggers, local disk. Expected values typed by hand."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from sdde import markers

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p03" / "captured" / "capture.json"


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_three_starters_per_writer_step(cap: Any) -> None:
    steps = cap["steps"]
    assert [s["step"] for s in steps] == ["w0", "w1", "w2", "w3", "w4", "w5", "w6"]
    assert [s["fixed_time"] for s in steps] == [0, 100, 150, 200, 300, 300, 300]
    assert [s["any_file"] for s in steps] == [None, 100, 150, 200, 300, 300, 300]
    assert [s["marker"]["state"] for s in steps] == ["waiting"] * 6 + ["ready"]
    assert steps[-1]["marker"]["rows"] == 300
    assert [(f["name"], f["rows"]) for f in cap["marker"]["files"]] == [
        ("part-1.csv", 100),
        ("part-2.csv", 100),
        ("part-3.csv", 100),
    ]


def test_missing_short_and_changed_files_are_held(cap: Any) -> None:
    checks = cap["checks"]
    assert {k: (v["state"], v["file"], v["reason"]) for k, v in checks.items()} == {
        "removed": ("held", "part-3.csv", "missing"),
        "short": ("held", "part-2.csv", "rows"),
        "changed_digit": ("held", "part-1.csv", "sha256"),
    }


def test_triggers(cap: Any) -> None:
    t = cap["triggers"]
    assert [t[k]["state"] for k in ("first", "again", "other_marker")] == [
        "done",
        "duplicate",
        "held",
    ]
    assert [t[k]["writer_called"] for k in ("first", "again", "other_marker")] == [
        True,
        False,
        False,
    ]
    assert t["other_marker"]["reason"] == "conflict"


def test_stop_between_output_and_done_record(cap: Any) -> None:
    s = cap["stopped"]
    assert (s["after_stop"]["output_rows"], s["after_stop"]["done_records"]) == (300, 0)
    assert (s["rerun"]["state"], s["done_records"]) == ("done", 1)
    assert s["rerun_output_sha256"] == s["after_stop"]["output_sha256"]


def test_empty_batch_and_deadline(cap: Any) -> None:
    assert (cap["empty"]["state"], cap["empty"]["rows"]) == ("ready", 0)
    d = cap["deadline"]
    assert (d["state"], d["checks"], d["first"], d["last"]) == ("timed_out", 37, "02:00", "05:00")


def test_wait_stops_when_the_marker_appears() -> None:
    seen = iter(["waiting", "waiting", "ready"])
    out = markers.wait(lambda: {"state": next(seen)})
    assert (out["state"], out["checks"], out["last"]) == ("ready", 3, "02:10")


def test_estimate() -> None:
    assert markers.estimate() == {"poke_slot_hours": 120.0, "checking_slot_hours": 0.8}
