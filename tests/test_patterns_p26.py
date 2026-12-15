"""P26 sorting and metadata pruning, PyIceberg and pyarrow. Expected values typed by hand.

Fixture: rides x000..x299; day = 2026-03-01 + n // 100; rider = r001 + n % 50; fare = 5 + n % 20.
Six files of 50 rows. So r007 is n % 50 == 6: six rides, two a day.
fare 12 is n % 20 == 7: 15 rides.
Sorted by rider, row i holds rider i // 6 + 1. Sorted by day then rider, each day is two files,
r001-r025 and r026-r050.
"""

import inspect
import json
import os
from pathlib import Path
from typing import Any, cast

import pytest

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "patterns" / "p26" / "captured" / "capture.json"
D1, D2, D3 = "2026-03-01", "2026-03-02", "2026-03-03"
R007 = ["x006", "x056", "x106", "x156", "x206", "x256"]
ROWS = {"day": 100, "r007": 6, "r009": 6, "both": 2, "fare": 15, "r007m": 0, "day4": 0}


@pytest.fixture(scope="module")
def cap() -> Any:
    return json.loads(Path(os.environ.get("SDDE_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def opened(case: Any, name: str) -> tuple[int, int]:
    found = case["filters"][name]
    return len(found["opened"]), found["opened_rows"]


def test_engine_and_fixture(cap: Any) -> None:
    assert cap["pyiceberg"] == "0.12.0"
    assert cap["fixture"] == {"rides": 300, "days": 3, "riders": 50, "files": 6}


@pytest.mark.parametrize(
    ("layout", "want"),
    [
        ("arrival", {"day": 2, "r007": 6, "r009": 6, "both": 2, "fare": 6}),
        ("rider", {"day": 6, "r007": 1, "r009": 2, "both": 1, "fare": 6}),
        ("day_rider", {"day": 2, "r007": 3, "r009": 3, "both": 1, "fare": 6}),
    ],
)
def test_files_opened_per_layout(cap: Any, layout: str, want: dict[str, int]) -> None:
    case = cap["layouts"][layout]
    assert [f["rows"] for f in case["files"]] == [50] * 6
    for name, files in want.items():
        assert opened(case, name) == (files, 50 * files), name
        assert case["filters"][name]["returned"] == ROWS[name], name
    assert case["filters"]["r007"]["ids"] == R007  # the same rides in every layout


def test_bounds_of_each_file(cap: Any) -> None:
    got = {
        name: [(f["bounds"]["ride_day"], f["bounds"]["rider_id"]) for f in case["files"]]
        for name, case in cap["layouts"].items()
    }
    every = ["r001", "r050"]
    assert got["arrival"] == [([d, d], every) for d in (D1, D1, D2, D2, D3, D3)]
    assert [r for _, r in got["rider"]] == [
        ["r001", "r009"],
        ["r009", "r017"],
        ["r017", "r025"],
        ["r026", "r034"],
        ["r034", "r042"],
        ["r042", "r050"],
    ]
    assert [d for d, _ in got["rider"]] == [[D1, D3]] * 6
    assert got["day_rider"] == [
        ([d, d], r) for d in (D1, D2, D3) for r in (["r001", "r025"], ["r026", "r050"])
    ]


@pytest.mark.parametrize("layout", ["arrival", "rider", "day_rider"])
def test_every_skipped_file_is_ruled_out_by_its_bounds(cap: Any, layout: str) -> None:
    case = cap["layouts"][layout]
    wanted: dict[str, dict[str, Any]] = {
        "day": {"ride_day": D1},
        "r007": {"rider_id": "r007"},
        "r009": {"rider_id": "r009"},
        "both": {"ride_day": D1, "rider_id": "r007"},
        "fare": {"fare": 12.0},
        "r007m": {"rider_id": "r007m"},
        "day4": {"ride_day": "2026-03-04"},
    }
    skipped = 0
    for name, want in wanted.items():
        for i, f in enumerate(case["files"]):
            if i not in case["filters"][name]["opened"]:
                skipped += 1
                assert any(not f["bounds"][c][0] <= v <= f["bounds"][c][1] for c, v in want.items())
    assert skipped > 0


def test_a_kept_file_may_hold_no_match(cap: Any) -> None:
    rider, arrival = cap["layouts"]["rider"], cap["layouts"]["arrival"]
    assert (opened(rider, "r007m"), rider["filters"]["r007m"]["returned"]) == ((1, 50), 0)
    assert (opened(arrival, "r007m"), arrival["filters"]["r007m"]["returned"]) == ((6, 300), 0)
    for case in cap["layouts"].values():  # a day with no rides: nothing to open
        assert (opened(case, "day4"), case["filters"]["day4"]["returned"]) == ((0, 0), 0)


def test_no_statistics_means_no_skip(cap: Any) -> None:
    s = cap["metrics_none"]
    for state in ("written", "set_to_full"):
        case = s[state]
        assert [f["bounds"] for f in case["files"]] == [{}] * 6, state
        for name, rows in ROWS.items():
            assert (opened(case, name), case["filters"][name]["returned"]) == ((6, 300), rows), name
    after = s["rewritten"]
    assert all(f["bounds"] for f in after["files"])
    assert opened(after, "day") == (2, 100)


def test_long_shared_prefix(cap: Any) -> None:
    default, full = cap["long_prefix"]["default"], cap["long_prefix"]["full"]
    assert default["lower"] == ["bike-share-ride-"] * 6
    assert (default["opened"], default["returned"]) == (6, 1)
    assert (full["opened"], full["returned"]) == (1, 1)
    assert full["lower"][1] == "bike-share-ride-2026-000050"


def test_a_declared_order_is_not_applied_by_the_append(cap: Any) -> None:
    s = cap["declared_order"]
    assert s["declared"] == ["rider_id"]
    assert s["files"] == 1
    assert s["stored_first"] == ["r050", "r049", "r048"]  # the rows went in newest first
    assert s["stored_as_given"] is True and s["sorted_by_rider"] is False


def test_new_arrival_files_overlap_the_sorted_ones(cap: Any) -> None:
    s = cap["appends"]
    assert (s["before"], s["after"]) == ([1, 6], [3, 8])  # files opened for r007, files in table


@pytest.mark.parametrize(
    ("other", "files", "rows"),
    [("append", 7, 301), ("delete_one", 6, 299), ("delete_file", 5, 250)],
)
def test_rewrite_from_an_old_load_is_refused(cap: Any, other: str, files: int, rows: int) -> None:
    s = cap["rewrite"][other]
    assert s["job"] == "ValidationException"
    assert (s["after_job"]["files"], s["after_job"]["rows"]) == (files, rows)
    assert s["after_job"] == s["after_other"]


def test_rewrite_of_a_quiet_table(cap: Any) -> None:
    s = cap["rewrite"]["quiet"]
    assert s["job"] == "committed"
    assert (s["after"]["files"], s["after"]["rows"], s["r007_files"]) == (6, 300, 1)
    assert s["after"]["ids_sha256"] == s["before"]["ids_sha256"]
    assert s["reader_during"] == s["before"]  # between two appends: still the old files
    assert s["reader_loaded_before"] == s["before"]


def test_two_rewrites_from_the_same_version(cap: Any) -> None:
    s = cap["rewrite"]["two_jobs"]
    assert (s["first"], s["second"]) == ("committed", "ValidationException")
    assert (s["after"]["files"], s["after"]["rows"], s["r007_files"]) == (6, 300, 1)


def test_crash_inside_the_rewrite_changes_nothing(cap: Any) -> None:
    s = cap["rewrite"]["crash"]
    assert s["job"] == "crashed"
    assert s["after"] == s["before"]
    assert (s["after"]["files"], s["after"]["rows"]) == (6, 300)


def test_rerun_after_a_refusal(cap: Any) -> None:
    s = cap["rewrite"]["rerun"]
    assert (s["first"], s["second"]) == ("ValidationException", "committed")
    assert (s["after"]["files"], s["after"]["rows"], s["after"]["late"]) == (7, 301, True)


def test_rewrite_of_an_empty_table(cap: Any) -> None:
    s = cap["rewrite"]["empty"]
    assert s["job"] == "committed"
    assert (s["after"]["files"], s["after"]["rows"]) == (0, 0)


def test_reloading_before_the_commit_erases_the_late_ride(cap: Any) -> None:
    s = cap["reload_before_commit"]
    assert s["job"] == "committed"
    assert (s["after_other"]["rows"], s["after_other"]["late"]) == (301, True)
    assert (s["after_job"]["rows"], s["after_job"]["late"]) == (300, False)


def test_one_file_skips_nothing(cap: Any) -> None:
    case = cap["one_file"]
    assert [f["rows"] for f in case["files"]] == [300]
    for name in ("day", "r007", "both"):
        assert (opened(case, name), case["filters"][name]["returned"]) == ((1, 300), ROWS[name])


def test_parquet_row_groups(cap: Any) -> None:
    s = cap["row_groups"]
    got = {name: (c["total"], c["r007"], c["day"]) for name, c in s.items()}
    assert got == {
        "arrival": (6, 6, 2),
        "rider": (6, 1, 6),
        "day_rider": (6, 3, 2),
        "no_statistics": (6, 6, 6),
    }


def test_cards_are_the_functions_that_ran(cap: Any) -> None:
    from sdde import pruning

    assert sorted(cap["cards"]) == ["files_opened", "resort", "write_sorted"]
    for name, text in cap["cards"].items():
        assert text.endswith("\n\n" + inspect.getsource(getattr(pruning, name))), name


def test_printed_cards_run_with_only_their_own_imports(cap: Any, tmp_path: Path) -> None:
    from sdde.capture.iceberg import open_catalog
    from sdde.partitions import SCHEMA, rides

    cards: dict[str, Any] = {}
    for name, text in cap["cards"].items():
        namespace: dict[str, Any] = {}
        exec(text, namespace)  # nothing but what the card itself imports
        cards[name] = namespace[name]
    with open_catalog(tmp_path) as opened:
        catalog = cast(Any, opened)  # create_table is partly untyped (pyarrow)
        catalog.create_namespace_if_not_exists("p26")
        catalog.create_table("p26.printed", SCHEMA)
        cards["write_sorted"](catalog.load_table("p26.printed"), rides("x"), ["rider_id"])
        assert len(cards["files_opened"](catalog.load_table("p26.printed"))) == 6
        cards["resort"](catalog.load_table("p26.printed"), ["ride_day", "rider_id"])
        assert len(cards["files_opened"](catalog.load_table("p26.printed"))) == 6
