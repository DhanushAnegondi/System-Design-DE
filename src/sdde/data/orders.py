"""Seeded generator for the orders case: data/orders/MODEL.md, planted rows in DEFECTS.md."""

import csv
import hashlib
import io
import json
import tempfile
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import cast

import numpy as np
import yaml

from sdde.data import names

DAY1 = datetime(2026, 11, 23)
DAY2 = DAY1 + timedelta(days=1)
# No random change may fall here, so the overlap defects stay the only ones (DEFECTS.md).
QUIET = (DAY2 + timedelta(minutes=50), DAY2 + timedelta(minutes=60))
# Relative order volume per UTC hour: an assumption for a business-to-business shop, not a
# claim about any real one.
HOURLY_WEIGHTS = (2, 1, 1, 1, 2, 3, 4, 6, 8, 10, 10, 9, 8, 9, 10, 10, 9, 8, 6, 5, 4, 3, 3, 2)
QUANTITY_SHARES = (0.55, 0.25, 0.12, 0.05, 0.02, 0.01)  # quantity 1 to 6
FIRST_ORDER, ORDER_COUNT, CUSTOMER_COUNT = 4801, 300, 40
NAMES = ("customers", "products", "orders", "order_changes")


class AssumptionsError(Exception):
    """The assumptions file is missing or does not hold a usable seed."""


@dataclass(frozen=True, slots=True)
class Change:
    status: str
    at: datetime
    applied_after_load: str = ""


def _day1(status: str, hour: int, minute: int) -> Change:
    return Change(status, DAY1.replace(hour=hour, minute=minute))


def _day2(status: str, hour: int, minute: int, applied_after_load: str = "") -> Change:
    return Change(status, DAY2.replace(hour=hour, minute=minute), applied_after_load)


# Copied from the "Planted rows" table in DEFECTS.md. The seed does not touch these.
PLANTED: dict[int, tuple[Change, ...]] = {
    4977: (_day2("placed", 0, 40), _day2("paid", 0, 56), _day2("shipped", 4, 56)),
    4821: (_day1("placed", 20, 0), _day1("paid", 20, 10), _day2("refunded", 0, 53, "load_0002")),
    5012: (_day2("placed", 1, 10), _day2("paid", 1, 20), _day2("shipped", 5, 0)),
} | {
    number: (_day1("placed", hour, 0), _day1("cancelled", hour, 30))
    for hour, number in enumerate((4830, 4851, 4872, 4893, 4914, 4935), start=9)
}


def load_seed(path: Path) -> int:
    try:
        document: object = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, yaml.YAMLError) as exc:
        raise AssumptionsError(f"cannot read {path}: {exc}") from exc
    section: object = None
    if isinstance(document, dict):
        section = cast("dict[str, object]", document).get("generator")
    seed: object = None
    if isinstance(section, dict):
        seed = cast("dict[str, object]", section).get("seed")
    # bool is a subclass of int; PCG64 rejects negative seeds.
    if not isinstance(seed, int) or isinstance(seed, bool) or seed < 0:
        raise AssumptionsError(f"{path}: generator.seed must be a non-negative integer")
    return seed


def _stamp(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")


def _csv(header: Sequence[str], rows: Iterable[Sequence[object]]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(header)
    writer.writerows(rows)
    return buffer.getvalue().encode("utf-8")


def _seconds(rng: np.random.Generator, low: int, high: int) -> timedelta:
    return timedelta(seconds=int(rng.integers(low, high, endpoint=True)))


def _lifecycle(rng: np.random.Generator, placed: datetime) -> list[Change]:
    changes = [Change("placed", placed)]
    # Day 1 has no random cancellations: the six planted ones are the backfill count (DQ-4).
    if placed >= DAY2 and rng.random() < 0.05:
        return [*changes, Change("cancelled", placed + _seconds(rng, 1, 3600))]
    paid = placed + _seconds(rng, 2 * 60, 30 * 60)
    changes.append(Change("paid", paid))
    outcome = rng.random()
    if outcome < 0.85:
        changes.append(Change("shipped", paid + _seconds(rng, 3600, 8 * 3600)))
    elif outcome < 0.91:
        changes.append(Change("refunded", paid + _seconds(rng, 2 * 3600, 20 * 3600)))
    return changes


def _histories(rng: np.random.Generator) -> dict[int, Sequence[Change]]:
    """Order number to its changes. Numbers are shuffled, so ids carry no time ordering."""
    numbers = [n for n in range(FIRST_ORDER, FIRST_ORDER + ORDER_COUNT) if n not in PLANTED]
    weights = np.array(HOURLY_WEIGHTS * 2, dtype=np.float64)
    per_hour = rng.multinomial(len(numbers), weights / weights.sum())
    hours = [hour for hour in range(len(per_hour)) for _ in range(int(per_hour[hour]))]
    histories: dict[int, Sequence[Change]] = dict(PLANTED)
    for index, hour in zip(rng.permutation(len(numbers)), hours, strict=True):
        while True:  # redraw the whole order rather than bend one delay
            placed = DAY1 + timedelta(hours=hour) + _seconds(rng, 0, 3599)
            changes = _lifecycle(rng, placed)
            if not any(QUIET[0] <= c.at < QUIET[1] for c in changes):
                break
        histories[numbers[int(index)]] = changes
    return dict(sorted(histories.items()))


def _customers(rng: np.random.Generator) -> list[list[str]]:
    regions = [list(names.PEOPLE)[int(i) % len(names.PEOPLE)] for i in rng.permutation(40)]
    stems, kinds = names.HANDLE_STEMS, names.HANDLE_KINDS
    handles = rng.choice(len(stems) * len(kinds), CUSTOMER_COUNT, replace=False)
    people: set[str] = set()
    rows: list[list[str]] = []
    for number, (region, handle) in enumerate(zip(regions, handles, strict=True), start=1):
        given, family = names.PEOPLE[region]
        contact = ""
        while not contact or contact in people:
            contact = f"{given[rng.integers(len(given))]} {family[rng.integers(len(family))]}"
        people.add(contact)
        kind, stem = divmod(int(handle), len(stems))
        # Every account predates the first order in the window.
        created = DAY1 - _seconds(rng, 30 * 86400, 700 * 86400)
        rows.append(
            [f"cus_{number:03d}", f"{stems[stem]}-{kinds[kind]}", contact, region, _stamp(created)]
        )
    return rows


def _products(rng: np.random.Generator) -> list[tuple[str, str, str, Decimal]]:
    cent = Decimal("0.01")
    return [
        (
            f"SKU-{number}",
            name,
            category,
            Decimal(str(rng.uniform(low, high))).quantize(cent, rounding=ROUND_HALF_UP),
        )
        for number, (category, name, low, high) in enumerate(names.PRODUCTS, start=1001)
    ]


def build(seed: int) -> dict[str, bytes]:
    """All output files as bytes, manifest.json last. Same seed, same bytes."""
    rng = np.random.Generator(np.random.PCG64(seed))
    customers = _customers(rng)
    products = _products(rng)
    histories = _histories(rng)
    orders: list[list[object]] = []
    for number, changes in histories.items():
        customer = customers[rng.integers(len(customers))][0]
        sku, _, _, price = products[rng.integers(len(products))]
        quantity = int(rng.choice(len(QUANTITY_SHARES), p=QUANTITY_SHARES)) + 1
        last = changes[-1]
        orders.append(
            [f"ord_{number}", customer, sku, quantity, price, quantity * price, "USD",
             last.status, _stamp(changes[0].at), _stamp(last.at)]
        )  # fmt: skip
    files = {
        "customers.csv": _csv(
            ("customer_id", "handle", "contact_name", "region", "created_at"), customers
        ),
        "products.csv": _csv(("sku", "name", "category", "unit_price"), products),
        "orders.csv": _csv(
            ("order_id", "customer_id", "sku", "quantity", "unit_price", "amount", "currency",
             "status", "placed_at", "updated_at"),
            orders,
        ),
        "order_changes.csv": _csv(
            ("order_id", "seq", "status", "changed_at", "applied_after_load"),
            (
                (f"ord_{number}", seq, c.status, _stamp(c.at), c.applied_after_load)
                for number, changes in histories.items()
                for seq, c in enumerate(changes, start=1)
            ),
        ),
    }  # fmt: skip
    manifest = {"files": {name: hashlib.sha256(raw).hexdigest() for name, raw in files.items()}}
    files["manifest.json"] = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode()
    return files


def write(files: dict[str, bytes], out: Path) -> None:
    """Stage everything first, so a failed write leaves the previous files in place."""
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as staging:
        for name, raw in files.items():
            (Path(staging) / name).write_bytes(raw)
        for name in files:
            (Path(staging) / name).replace(out / name)
