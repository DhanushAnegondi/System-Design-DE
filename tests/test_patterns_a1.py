"""A1 Parquet inside, PyArrow. Expected values typed by hand.

Fixture: rides 1..600; day = 2026-03-01 + (id - 1) // 100; zone cycles north, south, east, west,
central; note is "refund" on every tenth ride, else null. Six row groups of 100 in day order.
So day 2026-03-04 is rides 301..400 (group 3, counting from 0) and north is ids 1, 6, 11 .. 596.
"""

import json
import os
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "a1" / "captured" / "capture.json"
ALL = [0, 1, 2, 3, 4, 5]
DAYS = [f"2026-03-0{d}" for d in range(1, 7)]
FILES = ("day_order", "shuffled", "no_stats")


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def test_footer_and_chunks(cap: Any) -> None:
    case = cap["chunks"]
    assert cap["pyarrow"] == "26.0.1"
    assert (case["magic_start"], case["magic_end"]) == ("PAR1", "PAR1")
    assert case["footer_length"] == case["serialized_size"]
    assert [g["rows"] for g in case["groups"]] == [100] * 6
    for group in case["groups"]:
        cols = {c["name"]: c for c in group["columns"]}
        assert list(cols) == ["ride_id", "day", "zone", "fare_cents", "note"]
        assert cols["note"]["null_count"] == 90
    day4 = next(c for c in case["groups"][3]["columns"] if c["name"] == "day")
    assert (day4["min"], day4["max"]) == (DAYS[3], DAYS[3])


def test_codecs(cap: Any) -> None:
    sizes = {name: c["file_bytes"] for name, c in cap["codecs"].items()}
    assert list(sizes) == ["none", "snappy", "gzip", "zstd"]
    assert all(c["read_back_equal"] for c in cap["codecs"].values())
    assert max(sizes["snappy"], sizes["gzip"], sizes["zstd"]) < sizes["none"]


def test_day_ranges_per_variant(cap: Any) -> None:
    ranges = cap["day_ranges"]
    assert ranges["day_order"] == [[d, d] for d in DAYS]
    assert ranges["shuffled"] == [[DAYS[0], DAYS[5]]] * 6
    assert ranges["no_stats"] == [None] * 6


@pytest.mark.parametrize(
    ("name", "want"),
    [
        ("day", ([3], ALL, ALL)),
        ("zone", (ALL, ALL, ALL)),
        ("high_fare", (list[int](), list[int](), ALL)),
    ],
)
def test_selected_row_groups(cap: Any, name: str, want: tuple[list[int], ...]) -> None:
    assert tuple(cap["prune"][f][name] for f in FILES) == want


def test_answers_match_the_fixture_rows(cap: Any) -> None:
    want = {"day": list(range(301, 401)), "zone": list(range(1, 601, 5)), "high_fare": []}
    for name, ids in want.items():
        assert cap["expected_ids"][name] == ids, name
        for file in FILES:
            assert cap["answers"][file][name] == ids, (file, name)


def test_row_group_sizes(cap: Any) -> None:
    cases = [cap["groups"][n] for n in ("10", "100", "600")]
    assert [c["row_groups"] for c in cases] == [60, 6, 1]
    for key in ("file_bytes", "footer_bytes"):
        values = [c[key] for c in cases]
        assert values[0] > values[1] > values[2], key


def test_truncated_copies_fail_to_open(cap: Any) -> None:
    assert [(c["cut"], c["error"]) for c in cap["broken"]] == [
        ("last byte", "ArrowInvalid"),
        ("second half", "ArrowInvalid"),
    ]


def test_printed_code_output(cap: Any) -> None:
    lines = cap["printed"]["output"].splitlines()
    assert len(lines) == 6
    assert lines[3].startswith("4 2026-03-04 2026-03-04 ")  # numbered as the board and tables do


def test_rerun_gives_the_same_output(cap: Any) -> None:
    if "SDDE_CAPTURE" in os.environ:
        pytest.skip("a mutant file is under test")
    from sdde import parquet_inside

    assert json.loads(json.dumps(parquet_inside.capture())) == cap
