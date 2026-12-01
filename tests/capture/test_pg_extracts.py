"""The committed Postgres capture, re-read with csv, plus the capture command's offline error exits.

Windows and planted rows are copied by hand from data/orders/DEFECTS.md. The source truth is
recomputed here from data/orders/generated. PG_CAPTURE_DIR points the suite at another capture
(the overlap-0 mutation uses it).
"""

import csv
import json
import os
import re
import shutil
import subprocess
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "capture_pg.py"
GENERATED = ROOT / "data" / "orders" / "generated"
CAPTURE = Path(os.environ.get("PG_CAPTURE_DIR") or ROOT / "data" / "orders" / "captured")

LOADS = ("load_0001", "load_0002", "load_0003")
# DEFECTS.md "Load windows", from inclusive, to exclusive; 10 minute overlap on load_0003 only.
WINDOWS = {
    "load_0001": ("2026-11-23T00:00:00Z", "2026-11-24T00:00:00Z"),
    "load_0002": ("2026-11-24T00:00:00Z", "2026-11-24T01:00:00Z"),
    "load_0003": ("2026-11-24T00:50:00Z", "2026-11-24T02:00:00Z"),
}
# The load boundary: the watermark a load leaves behind.
BOUNDARY = {load: window[1] for load, window in WINDOWS.items()}
HEADER = [
    "order_id",
    "customer_id",
    "sku",
    "quantity",
    "unit_price",
    "amount",
    "currency",
    "status",
    "placed_at",
    "updated_at",
]
FIXED = HEADER[:7]

Row = dict[str, str]


def at(text: str) -> datetime:
    """Parses both the generator's `...Z` and Postgres' `2026-11-23 00:00:00+00`."""
    return datetime.fromisoformat(text + ":00" if re.search(r"\+\d\d$", text) else text)


def read(path: Path) -> list[Row]:
    with path.open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        rows = list(reader)
    assert reader.fieldnames == HEADER or path.parent == GENERATED, path.name
    return rows


def extract(load: str) -> list[Row]:
    return read(CAPTURE / "extract" / f"{load}.csv")


def source(load: str) -> list[Row]:
    return read(CAPTURE / "source" / f"after_{load}.csv")


def meta(load: str) -> dict[str, Any]:
    return json.loads((CAPTURE / "extract" / f"{load}.meta.json").read_text(encoding="utf-8"))


def only(rows: list[Row], order_id: str) -> Row:
    found = [row for row in rows if row["order_id"] == order_id]
    assert len(found) == 1, (order_id, found)
    return found[0]


def state(row: Row) -> tuple[str, datetime]:
    return row["status"], at(row["updated_at"])


@pytest.mark.parametrize("load", LOADS)
def test_meta(load: str) -> None:
    got = meta(load)
    assert got["load_id"] == load
    assert got["extract_sql"] == "sql/source/010_extract_window.sql"
    assert got["planted_retry"] == ("ord_5012" if load == "load_0003" else None)
    window = got["window"]
    assert (at(str(window["from"])), at(str(window["to"]))) == tuple(map(at, WINDOWS[load]))
    assert got["overlap_minutes"] == (10 if load == "load_0003" else 0)
    assert got["row_count"] == len(extract(load))
    previous = {"load_0002": BOUNDARY["load_0001"], "load_0003": BOUNDARY["load_0002"]}.get(load)
    before = got["watermark_before"]
    assert (None if before is None else at(str(before))) == (previous and at(previous))
    assert at(str(got["watermark_after"])) == at(BOUNDARY[load])
    assert re.match(r"PostgreSQL 19[.\d]* ", got["postgres_version"])


@pytest.mark.parametrize("load", LOADS)
def test_extract_is_the_source_rows_in_its_window(load: str) -> None:
    start, end = map(at, WINDOWS[load])
    rows = extract(load)
    assert rows
    unique = {row["order_id"]: row for row in rows}
    assert all(row == unique[row["order_id"]] for row in rows)
    truth = {r["order_id"]: r for r in source(load) if start <= at(r["updated_at"]) < end}
    assert unique == truth


@pytest.mark.parametrize("load", LOADS)
def test_source_is_the_history_as_of_the_boundary(load: str) -> None:
    with (GENERATED / "order_changes.csv").open(encoding="utf-8", newline="") as handle:
        changes = list(csv.DictReader(handle))
    expected: dict[str, tuple[str, datetime]] = {}
    for change in sorted(changes, key=lambda c: (c["order_id"], int(c["seq"]))):
        held = change["applied_after_load"]
        if at(change["changed_at"]) < at(BOUNDARY[load]) and (not held or held < load):
            expected[change["order_id"]] = (change["status"], at(change["changed_at"]))
    rows = source(load)
    assert {r["order_id"]: state(r) for r in rows} == expected
    assert len(rows) == len(expected)
    orders = {r["order_id"]: r for r in read(GENERATED / "orders.csv")}
    for row in rows:
        generated = orders[row["order_id"]]
        assert [row[c] for c in FIXED] == [generated[c] for c in FIXED]
        assert at(row["placed_at"]) == at(generated["placed_at"])


@pytest.mark.parametrize("load", LOADS)
def test_timestamps_are_utc_and_rows_are_in_query_order(load: str) -> None:
    extracted, snapshot = extract(load), source(load)
    for row in (*extracted, *snapshot):
        for column in ("placed_at", "updated_at"):
            assert re.fullmatch(r"\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?\+00", row[column]), row
    # The planted retry is appended after the query's own rows.
    queried = extracted[:-1] if load == "load_0003" else extracted
    keys = [(at(r["updated_at"]), r["order_id"]) for r in queried]
    assert keys == sorted(keys)
    ids = [r["order_id"] for r in snapshot]
    assert ids == sorted(ids)


def test_final_source_holds_only_orders_placed_before_the_last_boundary() -> None:
    placed = {
        r["order_id"]
        for r in read(GENERATED / "orders.csv")
        if at(r["placed_at"]) < at("2026-11-24T02:00:00Z")
    }
    assert {r["order_id"] for r in source("load_0003")} == placed
    assert len(placed) < 300


def test_dq1_overlap_order_is_in_two_extracts() -> None:
    carried = [load for load in LOADS if any(r["order_id"] == "ord_4977" for r in extract(load))]
    assert carried == ["load_0002", "load_0003"]
    for load in carried:
        assert state(only(extract(load), "ord_4977")) == ("paid", at("2026-11-24T00:56:00Z"))


def test_dq2_backdated_refund_reaches_only_the_overlapped_load() -> None:
    paid = ("paid", at("2026-11-23T20:10:00Z"))
    refunded = ("refunded", at("2026-11-24T00:53:00Z"))
    assert state(only(source("load_0002"), "ord_4821")) == paid
    assert not [r for r in extract("load_0002") if r["order_id"] == "ord_4821"]
    assert state(only(extract("load_0003"), "ord_4821")) == refunded
    assert state(only(source("load_0003"), "ord_4821")) == refunded


def test_dq5_one_row_twice_in_the_last_extract() -> None:
    for load, expected in (("load_0001", {}), ("load_0002", {}), ("load_0003", {"ord_5012": 2})):
        counts = Counter(r["order_id"] for r in extract(load))
        assert {k: v for k, v in counts.items() if v > 1} == expected, load
    assert meta("load_0003")["planted_retry"] == "ord_5012"
    assert extract("load_0003")[-1]["order_id"] == "ord_5012"
    assert len({r["order_id"] for r in source("load_0003")}) == len(source("load_0003"))


def test_captured_files_are_lf_and_name_no_machine() -> None:
    files = sorted(p for p in CAPTURE.glob("*/*") if p.parent.name in ("extract", "source"))
    assert [p.relative_to(CAPTURE).as_posix() for p in files] == [
        *(f"extract/{load}{suffix}" for load in LOADS for suffix in (".csv", ".meta.json")),
        *(f"source/after_{load}.csv" for load in LOADS),
    ]
    for path in files:
        data = path.read_bytes()
        assert b"\r" not in data and data.endswith(b"\n"), path.name
        assert not re.search(rb"[A-Za-z]:[\\/]|/Users/|/home/|file://", data)
        assert Path.home().name.lower().encode() not in data.lower()


def run(*args: str | Path, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [str(a) for a in args],
        cwd=ROOT,
        capture_output=True,
        text=True,
        env=None if env is None else {**os.environ, **env},
        timeout=120,
    )


def assert_fails(
    result: subprocess.CompletedProcess[str], code: int, message: str, out: Path
) -> None:
    assert result.returncode == code, result.stdout + result.stderr
    assert message in result.stderr
    assert "Traceback" not in result.stderr
    assert not out.exists()


@pytest.mark.parametrize(
    "text",
    [
        None,
        "loads: [",
        "",
        "loads: {}",
        "loads: {overlap_minutes: ten}",
        "loads: {overlap_minutes: true}",
        "loads: {overlap_minutes: -1}",
    ],
)
def test_script_exits_2_on_bad_assumptions(tmp_path: Path, text: str | None) -> None:
    path = tmp_path / "assumptions.yaml"
    if text is not None:
        path.write_text(text, encoding="utf-8")
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--no-compose", "--assumptions", path, "--out", out)
    assert_fails(result, 2, str(path), out)


@pytest.mark.parametrize(
    ("name", "old", "new"),
    [
        ("order_changes.csv", None, None),
        ("order_changes.csv", "changed_at", "changed"),
        ("order_changes.csv", "ord_4801,1", "ord_9999,1"),
        ("order_changes.csv", "load_0002", "load_0009"),
        ("order_changes.csv", "2026-11-23T07:09:45Z", "yesterday"),
    ],
)
def test_script_exits_2_on_bad_generated_data(
    tmp_path: Path, name: str, old: str | None, new: str | None
) -> None:
    generated = tmp_path / "generated"
    shutil.copytree(GENERATED, generated)
    path = generated / name
    if old is None or new is None:
        path.unlink()
    else:
        text = path.read_text(encoding="utf-8")
        assert old in text
        path.write_bytes(text.replace(old, new, 1).encode())
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--no-compose", "--generated", generated, "--out", out)
    assert_fails(result, 2, str(generated), out)


def test_script_exits_2_on_a_bad_argument(tmp_path: Path) -> None:
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--port", "nope", "--out", out)
    assert_fails(result, 2, "--port", out)


def test_script_exits_1_when_the_database_is_unreachable(tmp_path: Path) -> None:
    out = tmp_path / "out"
    # Docker is unreachable too: ignoring --no-compose would change the message.
    env = {"DOCKER_HOST": "tcp://127.0.0.1:1"}
    result = run(sys.executable, SCRIPT, "--no-compose", "--port", "1", "--out", out, env=env)
    assert_fails(result, 1, "cannot reach Postgres at 127.0.0.1:1", out)


@pytest.mark.parametrize("broken", ["no docker binary", "no docker daemon"])
def test_script_exits_1_when_compose_cannot_start_postgres(tmp_path: Path, broken: str) -> None:
    env = (
        {"PATH": str(tmp_path)}
        if broken == "no docker binary"
        else {"DOCKER_HOST": "tcp://127.0.0.1:1"}
    )
    out = tmp_path / "out"
    result = run(sys.executable, SCRIPT, "--out", out, env=env)
    assert_fails(result, 1, "docker compose could not start Postgres", out)


@pytest.mark.parametrize(
    ("target", "script"), [("capture-pg", "capture_pg.py"), ("estimate", "estimate.py")]
)
def test_make_recipe_runs_the_script_with_a_quoted_path(target: str, script: str) -> None:
    result = run("make", "--dry-run", target)
    assert result.returncode == 0, result.stderr
    assert re.search(rf'^uv run python "[^"]+/scripts/{script}"\s*$', result.stdout, re.M)
