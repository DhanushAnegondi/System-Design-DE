"""The Iceberg capture, re-read from its files, plus the capture command's entry points and exits.

Truth is data/orders/captured/source/after_load_*.csv and the extract files, read with csv.
Planted orders and numbers are copied by hand from data/orders/DEFECTS.md. The suite captures into
a temporary directory; a committed capture (or ICEBERG_CAPTURE_DIR) is checked the same way.
"""

# pyarrow ships no type stubs, so everything reached through it is Unknown to pyright.
# pyright: reportUnknownMemberType=false, reportUnknownArgumentType=false
# pyright: reportUnknownVariableType=false, reportMissingTypeStubs=false

import csv
import importlib
import json
import os
import re
import shutil
import subprocess
import sys
from collections import Counter
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from importlib.metadata import version
from pathlib import Path
from typing import Any, cast

import pyarrow.parquet as pq
import pytest

from sdde.capture import iceberg, readable, spark

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "capture_iceberg.py"
CAPTURED = ROOT / "data" / "orders" / "captured"
COMMITTED = Path(os.environ.get("ICEBERG_CAPTURE_DIR") or CAPTURED)

# The variant whose target must equal the source. The mutation points this at "naive".
EQUALITY_VARIANT = "idempotent"
LOAD_STEPS = ["load_0001", "load_0002", "load_0003_run1", "load_0003_run2"]
STEPS = {
    "idempotent": ["create", *LOAD_STEPS, "read", "time_travel", "backfill", "expire"],
    "naive": ["create", *LOAD_STEPS, "read", "backfill"],
}
TRUTH = {
    "load_0001": "after_load_0001",
    "load_0002": "after_load_0002",
    "load_0003_run1": "after_load_0003",
    "load_0003_run2": "after_load_0003",
}
COLUMNS = [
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
# DEFECTS.md planted rows.
DQ1, DQ2, DQ5 = "ord_4977", "ord_4821", "ord_5012"
DQ4 = {"ord_4830", "ord_4851", "ord_4872", "ord_4893", "ord_4914", "ord_4935"}
DAY1, DAY2 = "2026-11-23", "2026-11-24"

Rows = list[dict[str, str]]


def read_csv(path: Path) -> Rows:
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def extract(load: str) -> Rows:
    return read_csv(CAPTURED / "extract" / f"{load}.csv")


def truth(name: str) -> Rows:
    return read_csv(CAPTURED / "source" / f"{name}.csv")


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def run_script(*args: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), *map(str, args)],
        capture_output=True,
        text=True,
        cwd=ROOT / "tests",
    )


def key(row: dict[str, str]) -> tuple[str, ...]:
    return tuple(row[column] for column in COLUMNS)


def _text(value: object) -> str | None:
    """A parquet value as the extract CSVs write it."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S+00")
    return str(value)


class Capture:
    def __init__(self, root: Path) -> None:
        self.root = root

    def step(self, variant: str, step: str) -> Path:
        index = STEPS[variant].index(step) + 1
        return self.root / "iceberg" / variant / f"step_{index:02d}_{step}"

    def json(self, variant: str, step: str, name: str) -> Any:
        return load_json(self.step(variant, step) / name)

    def local(self, path: str) -> Path:
        assert path.startswith("warehouse/"), path
        return self.root / path

    def current_files(self, variant: str, step: str) -> list[dict[str, Any]]:
        current = self.json(variant, step, "metadata.json").get("current-snapshot-id")
        if current in (None, -1):
            return []
        return self.json(variant, step, "files.json")[str(current)]

    def rows(self, variant: str, step: str, columns: list[str] = COLUMNS) -> Rows:
        """The target at a step, read from the data files the current snapshot lists."""
        found: Rows = []
        for entry in self.current_files(variant, step):
            table = pq.ParquetFile(self.local(entry["path"])).read(columns=columns)
            for row in table.to_pylist():
                texts = {c: _text(row[c]) for c in columns}
                # The orders fill every column; an empty one would not be a row of the extract.
                assert None not in texts.values(), texts
                found.append(cast("dict[str, str]", texts))
        return found

    def counted(self, variant: str, step: str) -> Rows:
        """The rows that count at a step: the checks and the report read only these."""
        rows = self.rows(variant, step, [*COLUMNS, "counted"])
        return [{c: r[c] for c in COLUMNS} for r in rows if r["counted"] == "True"]


@pytest.fixture(scope="session")
def fresh(tmp_path_factory: pytest.TempPathFactory) -> Path:
    out = tmp_path_factory.mktemp("capture ( x )")
    result = run_script("--out", out)
    assert result.returncode == 0, result.stdout + result.stderr
    return out


# A fresh capture runs Spark in Docker; the committed one is read from disk.
SOURCES = [pytest.param("fresh", marks=pytest.mark.docker)] + (
    ["committed"] if (COMMITTED / "iceberg").is_dir() else []
)


@pytest.fixture(scope="session", params=SOURCES)
def capture(request: pytest.FixtureRequest) -> Capture:
    return Capture(request.getfixturevalue("fresh") if request.param == "fresh" else COMMITTED)


def by_id(rows: Rows) -> Counter[str]:
    return Counter(row["order_id"] for row in rows)


def amount(rows: Rows) -> Decimal:
    return sum((Decimal(row["amount"]) for row in rows), Decimal(0))


def identity(rows: Rows) -> list[tuple[str, str, datetime]]:
    return sorted(
        (r["order_id"], r["status"], datetime.fromisoformat(r["updated_at"])) for r in rows
    )


def lineage(capture: Capture, step: str) -> dict[str, str]:
    rows = capture.rows("idempotent", step, ["order_id", "_load_id"])
    return {row["order_id"]: row["_load_id"] for row in rows}


def day(rows: Rows, which: str) -> list[tuple[str, ...]]:
    return sorted(key(row) for row in rows if row["placed_at"].startswith(which))


# --- what the capture holds


def test_every_step_has_every_artifact(capture: Capture) -> None:
    names = ("metadata", "manifest-list", "files", "catalog", "tree", "verify", "step")
    for variant, steps in STEPS.items():
        folders = sorted(p.name for p in (capture.root / "iceberg" / variant).iterdir())
        assert folders == [capture.step(variant, step).name for step in steps]
        for step in steps:
            folder = capture.step(variant, step)
            for name in names:
                assert (folder / f"{name}.json").is_file(), f"{folder.name}/{name}.json"
            assert (folder / "run.out").read_text(encoding="utf-8").strip()


def test_snapshot_parent_chain_is_unbroken(capture: Capture) -> None:
    for variant in STEPS:
        snapshots = capture.json(variant, "backfill", "metadata.json")["snapshots"]
        assert len(snapshots) >= 4
        parents = [s.get("parent-snapshot-id") for s in snapshots]
        assert parents == [None, *[s["snapshot-id"] for s in snapshots[:-1]]]


RAW_METADATA = [
    CAPTURED / "warehouse/idempotent/db/orders/metadata",
    CAPTURED / "warehouse/naive/db/orders_naive/metadata",
]


def skip_without_raw_metadata(capture: Capture) -> None:
    # The public export leaves these out: they hold the absolute local warehouse location.
    if capture.root == CAPTURED and not all(p.is_dir() for p in RAW_METADATA):
        pytest.skip("raw Iceberg metadata is not in this copy (public export)")


def test_each_snapshot_has_its_manifest_list_and_manifests(capture: Capture) -> None:
    skip_without_raw_metadata(capture)
    for variant, steps in STEPS.items():
        for step in steps:
            snapshots = capture.json(variant, step, "metadata.json").get("snapshots", [])
            lists = capture.json(variant, step, "manifest-list.json")
            assert [item["snapshot_id"] for item in lists] == [s["snapshot-id"] for s in snapshots]
            files = capture.json(variant, step, "files.json")
            for snapshot, item in zip(snapshots, lists, strict=True):
                assert item["manifest_list"] == snapshot["manifest-list"]
                assert capture.local(item["manifest_list"]).is_file()
                live: set[str] = set()
                for manifest in item["manifests"]:
                    path = capture.local(manifest["manifest_path"])
                    assert path.is_file()
                    readable = capture.step(variant, step) / "manifests" / f"{path.stem}.json"
                    entries = load_json(readable)["entries"]
                    live |= {e["file_path"] for e in entries if e["status"] != "DELETED"}
                assert live == {f["path"] for f in files[str(snapshot["snapshot-id"])]}


def test_step_record_counts_the_snapshots_each_step_made(capture: Capture) -> None:
    for variant, steps in STEPS.items():
        seen: set[int] = set()
        for step in steps:
            metadata = capture.json(variant, step, "metadata.json")
            now = {s["snapshot-id"] for s in metadata.get("snapshots", [])}
            record = capture.json(variant, step, "step.json")
            assert set(record["new_snapshot_ids"]) == now - seen, (variant, step)
            if variant == "naive" and step in LOAD_STEPS:
                assert len(record["new_snapshot_ids"]) == 1
            seen = now
        assert capture.json(variant, "create", "step.json")["new_snapshot_ids"] == []


def test_catalog_pointer_names_a_metadata_file_in_the_tree(capture: Capture) -> None:
    skip_without_raw_metadata(capture)
    for variant, steps in STEPS.items():
        table = "orders" if variant == "idempotent" else "orders_naive"
        for step in steps:
            [row] = capture.json(variant, step, "catalog.json")
            assert (row["table_namespace"], row["table_name"]) == ("db", table)
            tree = {f["path"]: f["bytes"] for f in capture.json(variant, step, "tree.json")}
            assert tree[row["metadata_location"]] > 0
            assert capture.local(row["metadata_location"]).is_file()


# --- numbers


def test_target_equals_the_source_after_every_load(capture: Capture) -> None:
    for step in LOAD_STEPS:
        target = capture.rows(EQUALITY_VARIANT, step)
        source = truth(TRUTH[step])
        assert len(target) == len(source), step
        assert amount(target) == amount(source), step
        assert sorted(map(key, target)) == sorted(map(key, source)), step


def test_dq3_rerun_adds_nothing_idempotent_and_the_extract_naive(capture: Capture) -> None:
    n3 = len(extract("load_0003"))
    assert n3 == 9
    first, second = (capture.rows("naive", s) for s in LOAD_STEPS[2:])
    assert len(second) - len(first) == n3
    assert amount(second) - amount(first) == amount(extract("load_0003"))
    first, second = (capture.rows("idempotent", s) for s in LOAD_STEPS[2:])
    assert (len(second) - len(first), amount(second) - amount(first)) == (0, Decimal("0.00"))


def test_naive_exceeds_truth_by_the_defects_and_ordinary_updates(capture: Capture) -> None:
    extracts = [extract(load) for load in ("load_0001", "load_0002", "load_0003")]
    source = truth("after_load_0003")
    per_file = Counter(order for rows in extracts for order in {r["order_id"] for r in rows})
    assert set(per_file) == set(by_id(source))
    repeats = {order: files - 1 for order, files in per_file.items() if files > 1}
    assert repeats[DQ1] == 1
    ordinary = sum(extra for order, extra in repeats.items() if order != DQ1)
    dq1, dq5 = 1, 1
    excess = dq1 + dq5 + ordinary
    assert len(capture.rows("naive", "load_0003_run1")) - len(source) == excess
    assert len(capture.rows("naive", "load_0003_run2")) - len(source) == excess + 9
    for step, loads in (("load_0001", 1), ("load_0002", 2), ("load_0003_run1", 3)):
        appended = [key(r) for rows in extracts[:loads] for r in rows]
        assert sorted(map(key, capture.rows("naive", step))) == sorted(appended)


def test_dq1_dq5_copies_per_variant(capture: Capture) -> None:
    for step, naive_dq1, naive_dq5 in (("load_0003_run1", 2, 2), ("load_0003_run2", 3, 4)):
        naive = by_id(capture.rows("naive", step))
        assert (naive[DQ1], naive[DQ5]) == (naive_dq1, naive_dq5)
        merged = by_id(capture.rows("idempotent", step))
        assert (merged[DQ1], merged[DQ5]) == (1, 1)
    verify = capture.json("idempotent", "load_0003_run1", "verify.json")
    assert verify["050_extract_duplicates"] == [{"order_id": DQ5, "copies": 2}]
    assert verify["020_duplicate_keys"] == []
    naive_verify = capture.json("naive", "load_0003_run1", "verify.json")
    assert {"order_id": DQ5, "copies": 2} in naive_verify["020_duplicate_keys"]


def test_dq2_backdated_refund_reaches_the_target(capture: Capture) -> None:
    def status(step: str) -> list[str]:
        return [r["status"] for r in capture.rows("idempotent", step) if r["order_id"] == DQ2]

    assert status("load_0002") == ["paid"]
    assert status("load_0003_run1") == ["refunded"]


def test_dq4_backfill_keeps_day_1_and_marks_the_quick_cancellations(capture: Capture) -> None:
    before = capture.rows("idempotent", "load_0003_run2")
    flagged = capture.rows("idempotent", "backfill", [*COLUMNS, "counted"])
    after = [{c: r[c] for c in COLUMNS} for r in flagged]
    # Every order stays: a replayed older batch must find the excluded ones, or it inserts
    # them again.
    assert sorted(map(key, after)) == sorted(map(key, before))
    assert {r["order_id"] for r in flagged if r["counted"] == "False"} == DQ4
    assert {r["counted"] for r in flagged} == {"True", "False"}
    counted = capture.counted("idempotent", "backfill")
    assert set(by_id(before)) - set(by_id(counted)) == DQ4
    assert day(counted, DAY2) == day(before, DAY2)

    naive_before = capture.rows("naive", "load_0003_run2")
    naive_after = capture.rows("naive", "backfill")
    whole_day = len(day(truth("after_load_0003"), DAY1))
    assert len(day(naive_after, DAY1)) - len(day(naive_before, DAY1)) == whole_day
    assert set(by_id(naive_after)) >= DQ4
    assert day(naive_after, DAY2) == day(naive_before, DAY2)


def test_verify_results_match_the_data_files(capture: Capture) -> None:
    for variant, steps in STEPS.items():
        for step in steps:
            rows = capture.counted(variant, step)
            [totals] = capture.json(variant, step, "verify.json")["010_totals"]
            assert totals["row_count"] == len(rows), (variant, step)
            assert Decimal(totals["amount"]) == amount(rows), (variant, step)
            assert totals["order_count"] == len(by_id(rows)), (variant, step)
            per_day: dict[str, Rows] = {}
            for row in rows:
                per_day.setdefault(row["placed_at"][:10], []).append(row)
            found = [
                (d["placed_day"], d["row_count"], Decimal(d["amount"]))
                for d in capture.json(variant, step, "verify.json")["040_by_day"]
            ]
            expected = [(d, len(r), amount(r)) for d, r in sorted(per_day.items())]
            assert found == expected, (variant, step)
    for step in LOAD_STEPS:
        assert capture.json("idempotent", step, "verify.json")["030_diff_source"] == []
    assert capture.json("naive", "load_0003_run1", "verify.json")["030_diff_source"] != []


def test_read_scans_one_day_and_plans_only_its_files(capture: Capture) -> None:
    for variant in STEPS:
        scan = capture.json(variant, "read", "scan.json")
        before = capture.rows(variant, "load_0003_run2")
        expected = [r for r in before if r["placed_at"].startswith(DAY2)]
        assert scan["row_count"] == len(expected) == len(scan["rows"])
        assert identity(scan["rows"]) == identity(expected)
        assert scan["planned_files"]
        assert all(f"placed_at_day={DAY2}" in path for path in scan["planned_files"])


def test_time_travel_reads_the_first_load(capture: Capture) -> None:
    scan = capture.json("idempotent", "time_travel", "scan.json")
    [first] = capture.json("idempotent", "load_0001", "step.json")["new_snapshot_ids"]
    assert scan["snapshot_id"] == first
    assert identity(scan["rows"]) == identity(extract("load_0001"))
    assert {r["_load_id"] for r in scan["rows"]} == {"load_0001"}


def test_load_id_names_the_load_that_last_wrote_the_row(capture: Capture) -> None:
    newest: dict[str, tuple[datetime, str]] = {}
    for load in ("load_0001", "load_0002", "load_0003"):
        for row in extract(load):
            updated = datetime.fromisoformat(row["updated_at"])
            if row["order_id"] not in newest or updated > newest[row["order_id"]][0]:
                newest[row["order_id"]] = (updated, load)
    loaded = lineage(capture, "load_0003_run2")
    assert loaded == {order_id: load for order_id, (_, load) in newest.items()}
    assert loaded[DQ2] == "load_0003"


def test_backfilled_rows_carry_the_backfill_load_id(capture: Capture) -> None:
    rows = capture.rows("idempotent", "backfill")
    day1 = {r["order_id"] for r in rows if r["placed_at"].startswith(DAY1)}
    assert day1
    before = lineage(capture, "load_0003_run2")
    after = lineage(capture, "backfill")
    assert after == {k: "backfill" if k in day1 else before[k] for k in after}


def test_expire_records_unreferenced_and_deleted_separately(capture: Capture) -> None:
    before = capture.json("idempotent", "backfill", "metadata.json")["snapshots"]
    after = capture.json("idempotent", "expire", "metadata.json")["snapshots"]
    # "expire snapshots older than load_0003 run 1" (04 section 3.3): the run's own stay.
    run1 = capture.json("idempotent", "load_0003_run1", "step.json")["new_snapshot_ids"][0]
    ids = [s["snapshot-id"] for s in before]
    assert [s["snapshot-id"] for s in after] == ids[ids.index(run1) :]

    record = capture.json("idempotent", "expire", "expire.json")
    assert record["expired_snapshot_ids"] == ids[: ids.index(run1)]
    assert record["no_longer_referenced"]
    tree_before = {f["path"] for f in capture.json("idempotent", "backfill", "tree.json")}
    tree_after = {f["path"] for f in capture.json("idempotent", "expire", "tree.json")}
    assert record["deleted"] == sorted(tree_before - tree_after)
    live = capture.json("idempotent", "expire", "files.json").values()
    still = {f["path"] for files in live for f in files}
    assert not still & set(record["no_longer_referenced"])
    assert capture.rows("idempotent", "expire") == capture.rows("idempotent", "backfill")


def test_readable_copies_name_no_machine(capture: Capture) -> None:
    files = [p for p in (capture.root / "iceberg").rglob("*") if p.is_file()]
    assert len(files) > 100
    banned = [r"\b[A-Za-z]:[\\/]", r"file:/", re.escape(Path.home().name), r"System( |%20)Design"]
    for path in files:
        text = path.read_text(encoding="utf-8")
        for pattern in banned:
            assert not re.search(pattern, text, re.I), f"{path.name}: {pattern}"


def test_backfill_leaves_the_day_2_files_in_place(capture: Capture) -> None:
    for variant in STEPS:
        before, after = (
            {
                f["path"]
                for f in capture.current_files(variant, step)
                if f["partition"]["placed_at_day"] == DAY2
            }
            for step in ("load_0003_run2", "backfill")
        )
        assert before, variant
        assert before == after, variant


def test_versions_and_normalise_are_recorded(capture: Capture) -> None:
    versions = load_json(capture.root / "iceberg" / "versions.json")
    for package in ("pyiceberg", "pyarrow", "spark"):
        assert re.fullmatch(r"\d+(\.\d+)+", versions[package]), package
        if package == "spark":  # not installed here: it is the container image's
            assert f"spark:{versions[package]}-" in spark.IMAGE
        elif capture.root != COMMITTED:
            assert versions[package] == version(package)
    note = load_json(capture.root / "iceberg" / "normalise.json")
    assert note["to"] == "warehouse/"
    assert note["from"]
    assert note["rewritten"]


# The one absolute form found in a raw warehouse (metadata.json, avro manifests and manifest
# lists, catalog.db): the resolved warehouse path with forward slashes, followed by "/".
def test_writer_rewrites_the_forward_slash_warehouse_path(tmp_path: Path) -> None:
    warehouse = (tmp_path / "capture ( x )" / "warehouse").resolve()
    raw = f"{warehouse.as_posix()}/idempotent/db/orders/data/x.parquet"
    short = "warehouse/idempotent/db/orders/data/x.parquet"
    writer = readable.Writer(warehouse)
    writer.json(tmp_path / "out.json", {"file_path": raw})
    writer.text(tmp_path / "out.txt", f'"{raw}"')
    assert load_json(tmp_path / "out.json") == {"file_path": short}
    assert (tmp_path / "out.txt").read_text(encoding="utf-8") == f'"{short}"'


# --- merge rule


def order(order_id: str, status: str, minute: int) -> dict[str, Any]:
    placed = datetime(2026, 11, 24, tzinfo=UTC)
    return {
        "order_id": order_id,
        "customer_id": "cus_001",
        "sku": "SKU-1001",
        "quantity": 1,
        "unit_price": Decimal("10.00"),
        "amount": Decimal("10.00"),
        "currency": "USD",
        "status": status,
        "placed_at": placed,
        "updated_at": placed + timedelta(minutes=minute),
        "_load_id": "test",
        "_extracted_at": placed,
        "counted": True,
    }


def test_merge_keeps_the_newer_updated_at(tmp_path: Path) -> None:
    with iceberg.open_catalog(tmp_path) as catalog:
        table = iceberg.create_orders_table(catalog, "db.orders")

        def statuses() -> list[tuple[str, str]]:
            rows = table.scan().to_arrow().to_pylist()
            return sorted((r["order_id"], r["status"]) for r in rows)

        assert iceberg.merge(table, [order("a", "paid", 10)]) == (0, 1)
        assert iceberg.merge(table, [order("a", "placed", 5)]) == (0, 0), "stale row applied"
        assert statuses() == [("a", "paid")]
        assert iceberg.merge(table, [order("a", "refunded", 10)]) == (0, 0), "equal row applied"
        assert statuses() == [("a", "paid")]
        # one batch holding two versions and a repeat: only the newest survives
        new_b = order("b", "placed", 1)
        batch = [order("a", "refunded", 20), order("a", "shipped", 30), new_b, new_b]
        assert iceberg.merge(table, batch) == (1, 1)
        assert statuses() == [("a", "shipped"), ("b", "placed")]


def inputs_copy(tmp_path: Path) -> Path:
    captured = tmp_path / "inputs"
    for name in ("extract", "source"):
        shutil.copytree(CAPTURED / name, captured / name)
    return captured


@pytest.mark.docker
def test_dq2_without_the_overlap_the_target_keeps_paid(tmp_path: Path) -> None:
    captured = inputs_copy(tmp_path)
    path = captured / "extract" / "load_0003.csv"
    lines = path.read_bytes().split(b"\n")
    path.write_bytes(b"\n".join(line for line in lines if not line.startswith(DQ2.encode())))
    meta_path = captured / "extract" / "load_0003.meta.json"
    meta = load_json(meta_path)
    meta["row_count"] -= 1
    meta_path.write_text(json.dumps(meta), encoding="utf-8")
    result = run_script("--captured", captured, "--out", tmp_path / "out")
    assert result.returncode == 0, result.stderr
    rows = Capture(tmp_path / "out").rows("idempotent", "load_0003_run1")
    assert [r["status"] for r in rows if r["order_id"] == DQ2] == ["paid"]


# --- entry points and error exits


def make(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["make", *args], capture_output=True, text=True, cwd=ROOT)


@pytest.mark.docker
def test_second_run_into_the_same_directory_starts_from_empty(tmp_path: Path) -> None:
    counts: list[tuple[int, int]] = []
    for _ in range(2):
        result = make("capture-iceberg", f"OUT={tmp_path.as_posix()}")
        assert result.returncode == 0, result.stdout + result.stderr
        assert "wrote" in result.stdout
        parquet = list((tmp_path / "warehouse").rglob("*.parquet"))
        rows = Capture(tmp_path).rows("idempotent", "load_0003_run2")
        counts.append((len(parquet), len(rows)))
    assert counts[0] == counts[1]


@pytest.mark.parametrize(("target", "scripts"), [("capture-iceberg", 1), ("capture", 2)])
def test_make_targets_run_the_scripts(target: str, scripts: int) -> None:
    result = make("--dry-run", target)
    assert result.returncode == 0, result.stderr
    assert "capture_iceberg.py" in result.stdout
    assert result.stdout.count("scripts/capture_") == scripts
    assert "--out" not in result.stdout


def test_make_capture_passes_out_to_both_runs() -> None:
    result = make("--dry-run", "capture", "OUT=x y")
    assert result.returncode == 0, result.stderr
    assert 'capture_pg.py" --out "x y"' in result.stdout
    assert 'capture_iceberg.py" --captured "x y" --out "x y"' in result.stdout


def drop_extract(captured: Path) -> None:
    (captured / "extract" / "load_0002.csv").unlink()


def drop_source(captured: Path) -> None:
    (captured / "source" / "after_load_0003.csv").unlink()


def bad_value(captured: Path) -> None:
    path = captured / "extract" / "load_0001.csv"
    path.write_text(path.read_text().replace(",USD,", ",USD,,", 1), newline="")


def wrong_row_count(captured: Path) -> None:
    path = captured / "extract" / "load_0003.csv"
    path.write_text(path.read_text() + path.read_text().splitlines()[1] + "\n", newline="")


def bad_meta(captured: Path) -> None:
    (captured / "extract" / "load_0001.meta.json").write_text("{}")


@pytest.mark.parametrize(
    "damage", [drop_extract, drop_source, bad_value, wrong_row_count, bad_meta]
)
def test_bad_input_exits_2_and_writes_nothing(tmp_path: Path, damage: Any) -> None:
    captured = inputs_copy(tmp_path)
    damage(captured)
    result = run_script("--captured", captured, "--out", tmp_path / "out")
    assert result.returncode == 2, result.stderr
    assert result.stderr.startswith("error: ") and "load_000" in result.stderr
    assert "Traceback" not in result.stderr
    assert not (tmp_path / "out").exists()


@pytest.mark.docker
def test_verify_only_reruns_spark_over_a_saved_capture(tmp_path: Path) -> None:
    for folder in ("iceberg", "warehouse"):
        shutil.copytree(COMMITTED / folder, tmp_path / folder)
    saved = {p.relative_to(tmp_path): p.read_text("utf-8") for p in tmp_path.rglob("verify.json")}
    for path in saved:
        (tmp_path / path).unlink()
    before = {p: p.read_bytes() for p in tmp_path.rglob("metadata.json")}
    result = run_script("--out", tmp_path, "--verify-only")
    assert result.returncode == 0, result.stdout + result.stderr
    assert {p: (tmp_path / p).read_text("utf-8") for p in saved} == saved
    assert {p: p.read_bytes() for p in before} == before  # no table was rewritten


def test_unknown_argument_exits_2() -> None:
    result = run_script("--nope")
    assert result.returncode == 2
    assert "--nope" in result.stderr


def test_unwritable_output_exits_1(tmp_path: Path) -> None:
    (tmp_path / "out").write_text("a file, not a directory")
    result = run_script("--out", tmp_path / "out")
    assert result.returncode == 1, result.stderr
    assert result.stderr.startswith("error: cannot write")
    assert "Traceback" not in result.stderr


def test_engine_failure_exits_1(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(sys, "path", [str(ROOT / "scripts"), *sys.path])
    command = importlib.import_module("capture_iceberg")

    def broken(*_: object) -> None:
        raise spark.SparkError("no container")

    monkeypatch.setattr(iceberg, "merge", broken)
    monkeypatch.setattr(sys, "argv", ["capture_iceberg.py", "--out", str(tmp_path / "out")])
    assert command.main() == 1
    assert "error: capture failed: " in capsys.readouterr().err
