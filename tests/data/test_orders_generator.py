"""Orders generator, driven through its command line and re-read with csv and Decimal.

Expected values are copied by hand from data/orders/MODEL.md and data/orders/DEFECTS.md.
"""

import csv
import hashlib
import json
import re
import statistics
import subprocess
import sys
from collections import Counter
from collections.abc import Generator
from contextlib import contextmanager
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "generate_orders.py"
ASSUMPTIONS = ROOT / "data" / "orders" / "assumptions.yaml"
GENERATED = ROOT / "data" / "orders" / "generated"
NAMES = ("customers", "products", "orders", "order_changes")
OUTPUTS = (*(f"{n}.csv" for n in NAMES), "manifest.json")

HEADERS = {
    "customers": "customer_id,handle,contact_name,region,created_at",
    "products": "sku,name,category,unit_price",
    "orders": "order_id,customer_id,sku,quantity,unit_price,amount,currency,status,"
    "placed_at,updated_at",
    "order_changes": "order_id,seq,status,changed_at,applied_after_load",
}
STATUSES = {"placed", "paid", "shipped", "refunded", "cancelled"}
MONEY = re.compile(r"\d+\.\d{2}")
DAY1, DAY2 = "2026-11-23", "2026-11-24"

# DEFECTS.md "Planted rows": (status, changed_at, applied_after_load)
PLANTED = {
    "ord_4977": [
        ("placed", f"{DAY2}T00:40:00Z", ""),
        ("paid", f"{DAY2}T00:56:00Z", ""),
        ("shipped", f"{DAY2}T04:56:00Z", ""),
    ],
    "ord_4821": [
        ("placed", f"{DAY1}T20:00:00Z", ""),
        ("paid", f"{DAY1}T20:10:00Z", ""),
        ("refunded", f"{DAY2}T00:53:00Z", "load_0002"),
    ],
    "ord_5012": [
        ("placed", f"{DAY2}T01:10:00Z", ""),
        ("paid", f"{DAY2}T01:20:00Z", ""),
        ("shipped", f"{DAY2}T05:00:00Z", ""),
    ],
}
DQ4 = ["ord_4830", "ord_4851", "ord_4872", "ord_4893", "ord_4914", "ord_4935"]
for hour, order_id in enumerate(DQ4, start=9):
    PLANTED[order_id] = [
        ("placed", f"{DAY1}T{hour:02d}:00:00Z", ""),
        ("cancelled", f"{DAY1}T{hour:02d}:30:00Z", ""),
    ]

Rows = list[dict[str, str]]


def require_script() -> None:
    # Without this, a missing script exits 2 and the error-exit tests would pass by accident.
    assert SCRIPT.is_file(), f"missing file: {SCRIPT.relative_to(ROOT).as_posix()}"


def run_cli(*args: str | Path, cwd: Path = ROOT) -> subprocess.CompletedProcess[str]:
    require_script()
    return subprocess.run(
        [sys.executable, str(SCRIPT), *map(str, args)], cwd=cwd, capture_output=True, text=True
    )


def run_make(*args: str) -> subprocess.CompletedProcess[str]:
    require_script()
    return subprocess.run(["make", "data", *args], cwd=ROOT, capture_output=True, text=True)


def digests(directory: Path) -> dict[str, str]:
    return {
        f"{n}.csv": hashlib.sha256((directory / f"{n}.csv").read_bytes()).hexdigest() for n in NAMES
    }


def contents(directory: Path) -> dict[str, bytes]:
    return {name: (directory / name).read_bytes() for name in OUTPUTS}


@contextmanager
def generated_removed() -> Generator[dict[str, bytes]]:
    """Remove the committed output so a run that writes nothing cannot pass; restore it after."""
    require_script()
    saved = contents(GENERATED)
    try:
        for name in saved:
            (GENERATED / name).unlink()
        yield saved
    finally:
        GENERATED.mkdir(parents=True, exist_ok=True)
        for name, raw in saved.items():
            (GENERATED / name).write_bytes(raw)


def at(stamp: str) -> datetime:
    return datetime.strptime(stamp, "%Y-%m-%dT%H:%M:%SZ")


@pytest.fixture(scope="module")
def out(tmp_path_factory: pytest.TempPathFactory) -> Path:
    directory = tmp_path_factory.mktemp("orders")
    result = run_cli("--out", directory)
    assert result.returncode == 0, result.stdout + result.stderr
    return directory


@pytest.fixture(scope="module")
def data(out: Path) -> dict[str, Rows]:
    tables: dict[str, Rows] = {}
    for name in NAMES:
        with (out / f"{name}.csv").open(encoding="utf-8", newline="") as handle:
            tables[name] = list(csv.DictReader(handle))
    return tables


@pytest.fixture(scope="module")
def history(data: dict[str, Rows]) -> dict[str, Rows]:
    grouped: dict[str, Rows] = {}
    for row in data["order_changes"]:
        grouped.setdefault(row["order_id"], []).append(row)
    return grouped


# Entry points


def test_default_run_from_another_directory_reproduces_committed_output(tmp_path: Path) -> None:
    with generated_removed() as committed:
        result = run_cli(cwd=tmp_path)
        assert result.returncode == 0, result.stdout + result.stderr
        assert contents(GENERATED) == committed
    assert not list(tmp_path.iterdir())


def test_make_data_orders_without_out_writes_the_default_directory(out: Path) -> None:
    with generated_removed():
        result = run_make("CASE=orders")
        assert result.returncode == 0, result.stdout + result.stderr
        assert contents(GENERATED) == contents(out)


@pytest.mark.parametrize("name", ["plain", "dir (1)"])
def test_make_data_orders_writes_the_same_bytes(out: Path, tmp_path: Path, name: str) -> None:
    target = tmp_path / name
    result = run_make("CASE=orders", f"OUT={target.as_posix()}")
    assert result.returncode == 0, result.stdout + result.stderr
    assert contents(target) == contents(out)


@pytest.mark.parametrize("args", [(), ("CASE=nope",)], ids=["no-case", "unknown-case"])
def test_make_data_rejects_a_bad_case(args: tuple[str, ...]) -> None:
    result = run_make(*args)
    assert result.returncode != 0
    assert "not built" not in result.stdout + result.stderr


@pytest.mark.parametrize(
    "content",
    [
        None,
        "generator: [unclosed\n",
        "generator: {}\n",
        "generator:\n  seed: abc\n",
        "generator:\n  seed: true\n",
        "",
        "- generator\n",
    ],
    ids=[
        "missing-file",
        "bad-yaml",
        "no-seed",
        "seed-not-int",
        "seed-bool",
        "empty-file",
        "not-a-mapping",
    ],
)
def test_bad_assumptions_exit_2_and_write_nothing(tmp_path: Path, content: str | None) -> None:
    path = tmp_path / "bad-assumptions.yaml"
    if content is not None:
        path.write_text(content, encoding="utf-8")
    target = tmp_path / "out"
    result = run_cli("--assumptions", path, "--out", target)
    assert result.returncode == 2, result.stdout + result.stderr
    assert path.name in result.stderr
    assert "Traceback" not in result.stderr
    assert not list(target.rglob("*"))


def test_unknown_argument_exits_2() -> None:
    result = run_cli("--nope")
    assert result.returncode == 2
    assert "--nope" in result.stderr


def test_unwritable_output_exits_1(tmp_path: Path) -> None:
    blocker = tmp_path / "blocker"
    blocker.write_text("a file, not a directory", encoding="utf-8")
    result = run_cli("--out", blocker)
    assert result.returncode == 1, result.stdout + result.stderr
    assert blocker.name in result.stderr
    assert "Traceback" not in result.stderr


# Determinism and format


def test_two_runs_are_byte_identical_and_match_the_manifest(out: Path, tmp_path: Path) -> None:
    assert run_cli("--out", tmp_path).returncode == 0
    assert digests(tmp_path) == digests(out)
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["files"] == digests(out)
    assert (tmp_path / "manifest.json").read_bytes() == (out / "manifest.json").read_bytes()


def test_committed_files_match_a_fresh_run(out: Path) -> None:
    assert digests(GENERATED) == digests(out)


def test_seed_is_read_from_the_assumptions_file(out: Path, tmp_path: Path) -> None:
    text = ASSUMPTIONS.read_text(encoding="utf-8")
    assert "seed: 20261125" in text
    other = tmp_path / "other.yaml"
    other.write_text(text.replace("seed: 20261125", "seed: 1"), encoding="utf-8")
    result = run_cli("--assumptions", other, "--out", tmp_path / "out")
    assert result.returncode == 0, result.stdout + result.stderr
    changed, original = digests(tmp_path / "out"), digests(out)
    assert [name for name in original if changed[name] == original[name]] == []
    with (tmp_path / "out" / "order_changes.csv").open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    for order_id, expected in PLANTED.items():
        actual = [
            (r["status"], r["changed_at"], r["applied_after_load"])
            for r in rows
            if r["order_id"] == order_id
        ]
        assert actual == expected, order_id


@pytest.mark.parametrize("name", NAMES)
def test_file_format(out: Path, name: str) -> None:
    raw = (out / f"{name}.csv").read_bytes()
    assert b"\r" not in raw
    assert raw.decode("utf-8").split("\n")[0] == HEADERS[name]


# Model rules


def test_row_counts_and_unique_keys(data: dict[str, Rows]) -> None:
    for name, key, count in (
        ("customers", "customer_id", 40),
        ("products", "sku", 24),
        ("orders", "order_id", 300),
    ):
        keys = [row[key] for row in data[name]]
        assert len(keys) == count, name
        assert keys == sorted(set(keys)), f"{name}: keys not unique and sorted"
    assert {r["order_id"] for r in data["orders"]} == {f"ord_{n}" for n in range(4801, 5101)}
    changes = [(r["order_id"], int(r["seq"])) for r in data["order_changes"]]
    assert changes == sorted(set(changes))


def test_customers_and_products(data: dict[str, Rows]) -> None:
    for row in data["customers"]:
        assert re.fullmatch(r"cus_\d{3}", row["customer_id"])
        assert re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", row["handle"])
        assert row["contact_name"].strip()
        at(row["created_at"])
    assert len({r["handle"] for r in data["customers"]}) == 40
    assert {r["region"] for r in data["customers"]} == {"na", "eu", "apac", "latam"}
    for row in data["products"]:
        assert re.fullmatch(r"SKU-\d{4}", row["sku"])
        assert row["name"].strip()
        assert MONEY.fullmatch(row["unit_price"]), row
        assert Decimal("9.50") <= Decimal(row["unit_price"]) <= Decimal("480.00")
    categories = {"office", "packaging", "electronics", "cleaning", "furniture"}
    assert {r["category"] for r in data["products"]} <= categories


def test_foreign_keys_enums_and_money(data: dict[str, Rows]) -> None:
    customers = {r["customer_id"]: r for r in data["customers"]}
    price = {r["sku"]: r["unit_price"] for r in data["products"]}
    for row in data["orders"]:
        assert row["customer_id"] in customers, row
        assert row["unit_price"] == price[row["sku"]], row
        assert row["quantity"] in {"1", "2", "3", "4", "5", "6"}, row
        assert MONEY.fullmatch(row["amount"]), row
        assert Decimal(row["amount"]) == int(row["quantity"]) * Decimal(row["unit_price"]), row
        assert row["currency"] == "USD"
        assert row["status"] in STATUSES
        assert f"{DAY1}T00:00:00Z" <= row["placed_at"] <= f"{DAY2}T23:59:59Z", row
        assert at(row["placed_at"]) <= at(row["updated_at"]), row
        assert at(customers[row["customer_id"]]["created_at"]) <= at(row["placed_at"]), row
    assert {r["placed_at"][:10] for r in data["orders"]} == {DAY1, DAY2}


def test_order_ids_carry_no_time_ordering(data: dict[str, Rows]) -> None:
    # data["orders"] is sorted by order_id (checked above). Independent ids give a correlation near
    # 0 with standard error 1/sqrt(291) = 0.06; ids assigned by time, or by day, give above 0.8.
    times = [at(r["placed_at"]).timestamp() for r in data["orders"] if r["order_id"] not in PLANTED]
    assert abs(statistics.correlation(range(len(times)), times)) < 0.3


def test_no_order_is_left_placed(data: dict[str, Rows]) -> None:
    # MODEL.md lifecycle: every placed order is cancelled or paid.
    assert [r["order_id"] for r in data["orders"] if r["status"] == "placed"] == []


def test_history_agrees_with_current_state(data: dict[str, Rows], history: dict[str, Rows]) -> None:
    assert set(history) == {r["order_id"] for r in data["orders"]}
    for row in data["orders"]:
        steps = history[row["order_id"]]
        assert [int(s["seq"]) for s in steps] == list(range(1, len(steps) + 1))
        assert (steps[0]["status"], steps[0]["changed_at"]) == ("placed", row["placed_at"])
        assert (steps[-1]["status"], steps[-1]["changed_at"]) == (row["status"], row["updated_at"])


def test_lifecycle_transitions_and_delays(history: dict[str, Rows]) -> None:
    allowed = {  # (from, to): (min delay, max delay)
        ("placed", "cancelled"): (timedelta(seconds=1), timedelta(hours=1)),
        ("placed", "paid"): (timedelta(minutes=2), timedelta(minutes=30)),
        ("paid", "shipped"): (timedelta(hours=1), timedelta(hours=8)),
        ("paid", "refunded"): (timedelta(hours=2), timedelta(hours=20)),
    }
    seen: Counter[tuple[str, str]] = Counter()
    for order_id, steps in history.items():
        for before, after in zip(steps, steps[1:], strict=False):
            pair = (before["status"], after["status"])
            assert pair in allowed, (order_id, pair)
            low, high = allowed[pair]
            delay = at(after["changed_at"]) - at(before["changed_at"])
            assert low <= delay <= high, (order_id, pair, delay)
            seen[pair] += 1
    assert set(seen) == set(allowed)


def test_lifecycle_shares(data: dict[str, Rows]) -> None:
    # Shares from plan 04 section 2, over random orders only. Each band is the share plus or minus
    # about 2 to 5 binomial standard errors, sqrt(p(1-p)/n), and excludes 0%.
    random = [r for r in data["orders"] if r["order_id"] not in PLANTED]
    status = Counter(r["status"] for r in random)
    paid = status["paid"] + status["shipped"] + status["refunded"]  # n about 280
    assert 0.75 <= status["shipped"] / paid <= 0.95, status  # 85%, se 2.1 points
    assert 0.02 <= status["refunded"] / paid <= 0.12, status  # 6%, se 1.4 points
    assert 0.03 <= status["paid"] / paid <= 0.17, status  # the rest, 9%, se 1.7 points
    # Only day 2 has random cancellations (MODEL.md planting constraints). 5%, n about 145,
    # se 1.8 points.
    day2 = [r["status"] for r in random if r["placed_at"].startswith(DAY2)]
    assert 0.01 <= day2.count("cancelled") / len(day2) <= 0.12, Counter(day2)


# Planted defects


def test_planted_rows_match_defects_md(data: dict[str, Rows], history: dict[str, Rows]) -> None:
    for order_id, expected in PLANTED.items():
        actual = [
            (s["status"], s["changed_at"], s["applied_after_load"]) for s in history[order_id]
        ]
        assert actual == expected, order_id
    late = [r["order_id"] for r in data["order_changes"] if r["applied_after_load"]]
    assert late == ["ord_4821"]


def test_defects_md_lists_every_id_and_planted_order() -> None:
    require_script()
    text = (ROOT / "data" / "orders" / "DEFECTS.md").read_text(encoding="utf-8")
    for token in ["DQ-1", "DQ-2", "DQ-3", "DQ-4", "DQ-5", *PLANTED]:
        assert token in text, token


def changed_between(data: dict[str, Rows], start: str, end: str) -> list[str]:
    return sorted(r["order_id"] for r in data["order_changes"] if start <= r["changed_at"] < end)


def test_dq1_overlap_order(data: dict[str, Rows]) -> None:
    # The only changes in the 10 minute overlap are DQ-2 (00:53) and DQ-1 (00:56).
    window = changed_between(data, f"{DAY2}T00:50:00Z", f"{DAY2}T01:00:00Z")
    assert window == ["ord_4821", "ord_4977"]
    again = changed_between(data, f"{DAY2}T01:00:00Z", f"{DAY2}T02:00:00Z")
    assert "ord_4977" not in again


def test_dq2_backdated_refund(data: dict[str, Rows]) -> None:
    row = next(r for r in data["orders"] if r["order_id"] == "ord_4821")
    assert (row["status"], row["updated_at"]) == ("refunded", f"{DAY2}T00:53:00Z")


def test_dq4_day1_cancellations(data: dict[str, Rows]) -> None:
    cancelled = [
        r["order_id"]
        for r in data["orders"]
        if r["placed_at"].startswith(DAY1) and r["status"] == "cancelled"
    ]
    assert cancelled == DQ4  # 6 rows; day 2 cancellations are checked in test_lifecycle_shares


def test_dq5_target_order(data: dict[str, Rows], history: dict[str, Rows]) -> None:
    in_0003 = [
        s for s in history["ord_5012"] if f"{DAY2}T00:50:00Z" <= s["changed_at"] < f"{DAY2}T02"
    ]
    assert [s["status"] for s in in_0003] == ["placed", "paid"]
    # The generated source holds one row; the duplicate is added to the extract by capture.
    assert sum(r["order_id"] == "ord_5012" for r in data["orders"]) == 1
