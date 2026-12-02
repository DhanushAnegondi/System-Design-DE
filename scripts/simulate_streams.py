"""Write data/cdc/streams/simulated.json: the practice runs of cdc.md and m4-streams.md.

`uv run python scripts/simulate_streams.py`. Nothing runs on Snowflake. `--mutate offset` moves the
offset even when a run fails; `--mutate valid_from` dates versions by the run. Both write
results/batch5/mutant-sim-<name>.json.
"""

import json
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

from sdde import streamsim as ss

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "cdc" / "streams" / "simulated.json"
LABEL = "Simulation of the behaviour in Snowflake's documentation. Not run on Snowflake."
Row = ss.Row


def attempt(action: Callable[[], Any]) -> str | None:
    try:
        action()
    except ss.ProcedureError as exc:
        return str(exc)
    return None


# Orders, mirror table (shape A).


def order(order_id: int, status: str, amount: int, version: int, at: str) -> Row:
    return {
        "order_id": order_id,
        "status": status,
        "amount": amount,
        "source_version": version,
        "changed_at": at,
    }


SEED = [
    order(4821, "new", 30, 1, "09:00"),
    order(4822, "new", 18, 1, "09:00"),
    order(4823, "new", 45, 1, "09:00"),
]


class Shop:
    def __init__(self, rows: list[Row], *, load: bool = True):
        self.raw = ss.Table(rows)
        self.stream = ss.Stream(self.raw, "order_id", show_initial_rows=True)
        self.targets: dict[str, Any] = {"current": {}, "history": [], "rejected": []}
        self.steps: list[list[Any]] = []
        if load:
            self.task("09:00")

    def change(self, at: str, op: str, order_id: int, status: str = "", amount: int = 0) -> None:
        """One source statement: insert, update (new status) or delete."""
        old = next((r for r in self.raw.rows.values() if r["order_id"] == order_id), None)
        if op == "insert":
            self.raw.insert(order(order_id, status, amount, 1, at))
        elif op == "delete":
            self.raw.delete("order_id", order_id)
        else:
            assert old
            self.raw.update(
                "order_id",
                order_id,
                status=status,
                source_version=old["source_version"] + 1,
                changed_at=at,
            )
        self.steps.append([at, op, order_id, status or None])

    def task(self, run_at: str, *, fail: bool = False) -> str | None:
        return attempt(
            lambda: self.stream.run(
                self.targets,
                lambda records: ss.apply_orders(records, self.targets, run_at, fail=fail),
            )
        )

    def records(self) -> list[list[Any]]:
        return [
            [r["order_id"], r["status"], r["amount"], r[ss.ACTION], r[ss.ISUPDATE]]
            for r in self.stream.records()
        ]

    def state(self) -> dict[str, Any]:
        history = sorted(
            self.targets["history"], key=lambda h: (h["order_id"], h["valid_from"] or "")
        )
        return {
            "stream": self.records(),
            "current": [
                [c["order_id"], c["status"], c["amount"], c["source_version"]]
                for _, c in sorted(self.targets["current"].items())
            ],
            "history": [
                [h[k] for k in ("order_id", "status", "amount", "valid_from", "valid_to")]
                for h in history
            ],
            "rejected": [
                [r[k] for k in ("order_id", "status", "amount", "changed_at")]
                for r in self.targets["rejected"]
            ],
        }

    def run(self, run_at: str, *, fail: bool = False) -> dict[str, Any]:
        steps, self.steps = self.steps, []
        out = {"run_at": run_at, "source_steps": steps, "stream": self.records()}
        error = self.task(run_at, fail=fail)
        return out | {"error": error, "after": self.state()}


def orders() -> dict[str, Any]:
    shop = Shop(SEED, load=False)
    first, second = shop.records(), shop.records()
    out: dict[str, Any] = {
        "run1": {"first_select": first, "second_select": second} | shop.run("09:00")
    }
    shop.change("09:05", "update", 4821, "paid")
    shop.change("09:10", "update", 4821, "refunded")
    shop.change("09:11", "delete", 4822)
    shop.change("09:12", "insert", 4824, "new", 12)
    shop.change("09:15", "update", 4824, "paid")
    shop.change("09:16", "insert", 4825, "new", 7)
    shop.change("09:17", "delete", 4825)
    out["run2"] = shop.run("09:20")
    shop.change("09:25", "update", 4823, "paid")
    out["run3_failed"] = shop.run("09:30", fail=True)
    shop.change("09:32", "update", 4823, "shipped")
    out["run3"] = shop.run("09:35")
    out["rerun_empty"] = shop.run("09:40")

    table = ss.Table()
    stream = ss.Stream(table, "order_id")
    table.insert(SEED[0])
    before = stream.records()
    written: list[Row] = []
    stream.run({}, lambda records: written.extend(r for r in records if r["amount"] < 0))
    out["filtered_dml"] = {
        "before": before,
        "rows_written": len(written),
        "after": stream.records(),
    }

    shop = Shop(SEED[:1])
    shop.change("09:02", "delete", 4821)
    shop.change("09:03", "insert", 4821, "new", 30)
    out["delete_reinsert"] = shop.run("09:05")

    shop = Shop(SEED[1:2])
    shop.change("09:11", "delete", 4822)
    shop.task("09:20")
    shop.change("09:15", "insert", 4822, "new", 18)  # stamped before the close, seen after it
    out["late_reinsert"] = shop.run("09:25")

    shop = Shop(SEED[:1])
    shop.change("09:02", "update", 4821, "paid")
    shop.change("09:03", "update", 4821, "new")
    out["a_b_a"] = shop.run("09:05")

    shop = Shop([SEED[0], SEED[0] | {"status": "paid"}], load=False)
    out["duplicate_key"] = shop.run("09:00")
    return out


# Orders, change log (shape B).


def logged(order_id: int, op: str, status: str, version: int) -> Row:
    return {
        "order_id": order_id,
        "op": op,
        "status": status,
        "amount": 30 if order_id == 4821 else 18,
        "source_version": version,
    }


BATCHES = [
    [logged(4821, "update", "paid", 2), logged(4821, "update", "refunded", 3)],
    [logged(4821, "update", "paid", 2), logged(4822, "delete", "new", 2)],
    [logged(4822, "update", "paid", 1)],
]
START = [logged(4821, "insert", "new", 1), logged(4822, "insert", "new", 1)]


def log_runs(
    start: list[Row], batches: list[list[Row]], *, mark_deletes: bool = True
) -> tuple[list[dict[str, Any]], ss.Table]:
    table = ss.Table()
    stream = ss.Stream(table, "order_id", append_only=True)
    targets: dict[str, Any] = {"orders": {}}
    runs: list[dict[str, Any]] = []
    for number, batch in enumerate([start, *batches]):
        for row in batch:
            table.insert(row)
        error = attempt(
            lambda: stream.run(
                targets, lambda r: ss.apply_log(r, targets, mark_deletes=mark_deletes)
            )
        )
        if number:  # batch 0 is the starting state
            rows = [
                [o[k] for k in ("order_id", "status", "source_version", "is_deleted")]
                for _, o in sorted(targets["orders"].items())
            ]
            runs.append({"batch": batch, "error": error, "rows": rows})
    return runs, table


def conflicts_in(table: ss.Table) -> list[list[int]]:
    """The check query: one key and version logged with two contents."""
    seen: dict[tuple[int, int], set[tuple[Any, ...]]] = {}
    for r in table.rows.values():
        seen.setdefault((r["order_id"], r["source_version"]), set()).add(
            (r["op"], r["status"], r["amount"])
        )
    return [list(k) for k, contents in sorted(seen.items()) if len(contents) > 1]


def change_log() -> dict[str, Any]:
    tie = [logged(4821, "update", "paid", 2), logged(4821, "update", "refunded", 2)]
    later, table = log_runs(START[:1], [tie[:1], tie[1:]])
    return {
        "marked": {"runs": log_runs(START, BATCHES)[0]},
        "hard_delete": {"runs": log_runs(START, BATCHES, mark_deletes=False)[0]},
        "unseen_delete": log_runs([], [[logged(4830, "delete", "new", 4)]])[0][0],
        "tie_in_batch": log_runs(START[:1], [tie])[0][0],
        "tie_later": later[-1] | {"conflicts_in_log": conflicts_in(table)},
    }


# Station history (m4-streams.md).


def station(version: int, at: str, name: str, capacity: int, zone: str, active: bool = True) -> Row:
    return {
        "station_id": "S1",
        "source_version": version,
        "effective_at": at,
        "name": name,
        "capacity": capacity,
        "zone": zone,
        "is_active": active,
    }


V1 = station(1, "06-01", "Pier 1", 20, "Harbor")
V2 = station(2, "07-10", "Pier 1", 20, "Old Town")
V3 = station(3, "07-15", "Pier One", 20, "Old Town")
V4 = station(4, "07-20", "Pier One", 24, "Old Town")
RIDES = ["07-08 09:00", "07-09 23:59:59", "07-10 00:00", "07-12 09:00", "07-21 09:00"]


def versions_of(targets: dict[str, Any]) -> list[list[Any]]:
    return [
        [v[k] for k in ("valid_from", "valid_to", "name", "capacity", "zone", "is_active")]
        for v in sorted(targets["dim"], key=lambda v: v["valid_from"])
    ]


def station_result(targets: dict[str, Any]) -> dict[str, Any]:
    zones: dict[str, int] = {}
    for start in RIDES:
        for v in targets["dim"]:
            if v["valid_from"] <= start and (v["valid_to"] is None or start < v["valid_to"]):
                zones[v["zone"]] = zones.get(v["zone"], 0) + 1
    return {
        "versions": versions_of(targets),
        "rides_by_zone": zones,
        "held": [[h["source_version"], h["reason"]] for h in targets["held"]],
        "stored_version": targets["state"]["S1"]["source_version"],
    }


class Mirror:
    """raw.stations updated in place, a standard stream on it."""

    def __init__(self) -> None:
        self.raw = ss.Table()
        self.stream = ss.Stream(self.raw, "station_id")
        self.targets: dict[str, Any] = {"dim": [], "state": {}, "held": []}
        self.write(V1)
        self.task("06-02")

    def write(self, row: Row) -> None:
        if self.raw.rows:
            self.raw.update("station_id", row["station_id"], **row)
        else:
            self.raw.insert(row)

    def task(self, run_at: str, *, fail: bool = False) -> str | None:
        def body(records: list[Row]) -> None:
            ss.apply_stations(records, self.targets, run_at, fail=fail)

        return attempt(lambda: self.stream.run(self.targets, body))

    def versions(self) -> list[list[Any]]:
        return versions_of(self.targets)

    def result(self) -> dict[str, Any]:
        return station_result(self.targets)


def mirror(*batches: tuple[str, list[Row]]) -> Mirror:
    """After V1: write each batch's rows, then run the task."""
    out = Mirror()
    for run_at, rows in batches:
        for row in rows:
            out.write(row)
        out.task(run_at)
    return out


class Log:
    """raw.station_changes appended to, an append-only stream on it, station_pending."""

    def __init__(self) -> None:
        self.table = ss.Table()
        self.stream = ss.Stream(self.table, "station_id", append_only=True)
        self.targets: dict[str, Any] = {
            "dim": [],
            "state": {},
            "held": [],
            "pending": {},
            "gap": [],
        }
        self.load("06-02", [V1])

    def load(self, run_at: str, rows: list[Row]) -> dict[str, Any]:
        """Append one file's rows, then run the task."""
        for row in rows:
            self.table.insert({"op": "upsert"} | row)
        self.stream.run(self.targets, lambda r: ss.apply_station_log(r, self.targets, run_at))
        return station_result(self.targets) | {
            "pending": sorted(version for _, version in self.targets["pending"]),
            "gap": self.targets["gap"],
        }


def change_table(*batches: tuple[str, list[Row]]) -> dict[str, Any]:
    log = Log()
    out = log.load("06-02", [])
    for run_at, rows in batches:
        out = log.load(run_at, rows)
    return out


def out_of_order() -> dict[str, Any]:
    log = Log()
    return {"first": log.load("07-16", [V3]), "second": log.load("07-17", [V2])}


def scd() -> dict[str, Any]:
    usual = (("07-16", [V2, V3]), ("07-21", [V4]))
    back = [V2, station(3, "07-15", "Pier 1", 20, "Harbor")]
    deleted = Mirror()
    deleted.raw.delete("station_id", "S1")
    deleted.task("07-02")
    failing = Mirror()
    failing.write(V2)
    failing.write(V3)
    error = failing.task("07-16", fail=True)
    after_failure = failing.versions()
    waiting = [[r["source_version"], r[ss.ACTION]] for r in failing.stream.records()]
    failing.write(V4)
    failing.task("07-21")
    after_retry = failing.versions()
    failing.task("07-22")
    return {
        "inputs": {"versions": [V1, V2, V3, V4], "ride_starts": RIDES},
        "mirror": mirror(*usual).result(),
        "mirror_after_each": mirror(("07-11", [V2]), ("07-16", [V3]), ("07-21", [V4])).result(),
        "log": change_table(*usual),
        "there_and_back": {
            "mirror": mirror(("07-16", back)).result(),
            "log": change_table(("07-16", back)),
        },
        "stale": mirror(*usual, ("07-22", [V2])).result(),
        "conflict": mirror(*usual, ("07-22", [V4 | {"capacity": 30}])).result(),
        "late": mirror(*usual, ("07-22", [station(5, "07-18", "Pier One", 24, "Harbor")])).result(),
        "soft_delete": mirror(
            ("07-11", [station(2, "07-10", "Pier 1", 20, "Harbor", False)])
        ).result(),
        "hard_delete": deleted.result(),
        "out_of_order": out_of_order(),
        # A file loaded twice; another content under an applied version; a delete event.
        "log_resend": change_table(("07-16", [V2, V3, V2]), ("07-21", [V4, V3])),
        "log_conflict": change_table(("07-11", [V2]), ("07-12", [V2 | {"capacity": 30}])),
        "log_delete": change_table(("07-02", [V1 | {"op": "delete", "source_version": 2}])),
        "failure": {
            "error": error,
            "after_failure": after_failure,
            "stream_after_failure": waiting,
            "after_retry": after_retry,
            "after_empty_rerun": failing.versions(),
        },
    }


def build() -> dict[str, Any]:
    return {
        "simulated": True,
        "label": LABEL,
        "not_modelled": [
            "SYSTEM$STREAM_HAS_DATA false positives",
            "stream staleness",
            "METADATA$ROW_ID values",
            "concurrent sessions",
        ],
        "columns": {
            "source_steps": ["at", "statement", "order_id", "status"],
            "stream": ["order_id", "status", "amount", ss.ACTION, ss.ISUPDATE],
            "current": ["order_id", "status", "amount", "source_version"],
            "history": ["order_id", "status", "amount", "valid_from", "valid_to"],
            "rejected": ["order_id", "status", "amount", "changed_at"],
            "change_log_rows": ["order_id", "status", "source_version", "is_deleted"],
            "versions": ["valid_from", "valid_to", "name", "capacity", "zone", "is_active"],
            "held": ["source_version", "reason"],
        },
        "orders": orders(),
        "change_log": change_log(),
        "scd": scd(),
    }


def mutate(name: str) -> None:
    if name == "offset":
        run = ss.Stream.run

        def always_advance(stream: ss.Stream, targets: Any, body: Any) -> None:
            start = dict(stream.table.rows)
            try:
                run(stream, targets, body)
            finally:
                stream.advance(start)

        ss.Stream.run = always_advance  # pyright: ignore[reportAttributeAccessIssue]
    elif name == "valid_from":
        ss.version_start = lambda row, run_at: run_at
    else:
        raise SystemExit(f"unknown mutation: {name}")


def main() -> int:
    out = OUT
    if sys.argv[1:2] == ["--mutate"]:
        mutate(sys.argv[2])
        out = ROOT / "results" / "batch5" / f"mutant-sim-{sys.argv[2]}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(build(), indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"simulated (not run on Snowflake): wrote {out.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
