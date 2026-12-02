"""Simulation of the documented behaviour of Snowflake streams, plus the procedures of cdc.md and
m4-streams.md. Not Snowflake.

Modelled: a stream holds an offset, not data; it returns the net difference by row identity between
the offset and the table at transaction start; an update is a DELETE and an INSERT with ISUPDATE
true; only a committed transaction moves the offset.
Not modelled: SYSTEM$STREAM_HAS_DATA false positives, staleness, row id values, concurrent sessions.
Where the documentation does not say what happens, the simulation raises instead of choosing.
"""

import copy
import hashlib
import json
from collections.abc import Callable
from typing import Any

Row = dict[str, Any]
ACTION, ISUPDATE = "METADATA$ACTION", "METADATA$ISUPDATE"


class ProcedureError(Exception):
    """An unhandled error: the open transaction is rolled back."""


class Table:
    """Rows under a hidden identity. A changed row is replaced, never mutated."""

    def __init__(self, rows: list[Row] | None = None):
        self.rows: dict[int, Row] = {}
        self._made = 0
        for row in rows or []:
            self.insert(row)

    def insert(self, row: Row) -> None:
        self._made += 1
        self.rows[self._made] = dict(row)

    def update(self, key: str, value: Any, **changes: Any) -> None:
        for rid, row in self.rows.items():
            if row[key] == value:
                self.rows[rid] = row | changes

    def delete(self, key: str, value: Any) -> None:
        self.rows = {rid: row for rid, row in self.rows.items() if row[key] != value}


class Stream:
    def __init__(
        self, table: Table, key: str, *, append_only: bool = False, show_initial_rows: bool = False
    ):
        self.table, self.key, self.append_only = table, key, append_only
        self.offset = dict(table.rows)
        self.initial = show_initial_rows  # true until the first consumption

    def records(self, at: dict[int, Row] | None = None) -> list[Row]:
        """What a SELECT returns. It does not move the offset."""
        now = self.table.rows if at is None else at
        out: list[Row] = []

        def record(row: Row, action: str, is_update: bool = False) -> None:
            out.append(row | {ACTION: action, ISUPDATE: is_update})

        if self.initial:
            for row in self.offset.values():
                record(row, "INSERT")
        else:
            for rid in sorted(self.offset.keys() | now.keys()):
                old, new = self.offset.get(rid), now.get(rid)
                if self.append_only:
                    if old is None and new is not None:
                        record(new, "INSERT")
                elif old is None and new is not None:
                    record(new, "INSERT")
                elif new is None and old is not None:
                    record(old, "DELETE")
                elif old is not new and old is not None and new is not None:
                    if old == new:
                        raise ValueError("every column back to its old value: not documented")
                    record(old, "DELETE", True)
                    record(new, "INSERT", True)
        return sorted(out, key=lambda r: (r[self.key], r[ACTION]))

    def advance(self, to: dict[int, Row]) -> None:
        self.offset, self.initial = to, False

    def run(self, targets: dict[str, Any], body: Callable[[list[Row]], Any]) -> None:
        """One explicit transaction with a DML statement that selects from the stream.

        The stream is read as of the transaction's start. On an error the targets and the offset
        stay; on commit the offset moves to the start, whatever the statement filtered out.
        """
        start = dict(self.table.rows)
        if self.initial and start != self.offset:
            raise ValueError("source changed before the first consumption: not documented here")
        saved = copy.deepcopy(targets)
        try:
            body(self.records(start))
        except ProcedureError:
            targets.clear()
            targets.update(saved)
            raise
        self.advance(start)


def latest(records: list[Row], key: str) -> list[Row]:
    """One record per key, the INSERT one if there is one (the QUALIFY of the claim sheet)."""
    chosen: dict[Any, Row] = {}
    for record in records:
        if record[key] not in chosen or record[ACTION] == "INSERT":
            chosen[record[key]] = record
    return list(chosen.values())


def check_keys(records: list[Row], key: str) -> None:
    """The guard both procedures run on the stream itself: no empty id, one record per action."""
    seen = [(r[key], r[ACTION]) for r in records]
    if bad := sorted({str(k) for k, a in seen if k is None or seen.count((k, a)) > 1}):
        raise ProcedureError(f"empty or repeated {key} in the stream: {', '.join(bad)}")


def apply_orders(records: list[Row], targets: dict[str, Any], run_at: str, *, fail: bool) -> None:
    """cdc.md: guard, current MERGE, refused rows, history close, history insert."""
    check_keys(records, "order_id")
    current: dict[int, Row] = targets["current"]
    history: list[Row] = targets["history"]
    rows = latest(records, "order_id")
    for s in rows:
        key = s["order_id"]
        if s[ACTION] == "DELETE":
            current.pop(key, None)
        else:
            current[key] = {k: s[k] for k in ("order_id", "status", "amount", "source_version")}
    if fail:
        raise ProcedureError("injected failure after the first MERGE")

    def open_version(order_id: int) -> Row | None:
        return next((h for h in history if h["order_id"] == order_id and h["is_current"]), None)

    def out_of_time(s: Row) -> bool:
        """A new value must be stamped after the open version, a new row at or after the close."""
        if s["changed_at"] is None:
            return True
        if h := open_version(s["order_id"]):
            differs = (h["status"], h["amount"]) != (s["status"], s["amount"])
            return differs and s["changed_at"] <= h["valid_from"]
        closes = [h["valid_to"] for h in history if h["order_id"] == s["order_id"]]
        return bool(closes) and s["changed_at"] < max(closes)

    refused = [s for s in rows if s[ACTION] == "INSERT" and out_of_time(s)]
    targets["rejected"] += [
        {k: s[k] for k in ("order_id", "status", "amount", "changed_at")} | {"run_at": run_at}
        for s in refused
    ]
    rows = [s for s in rows if s not in refused]
    for s in rows:
        h = open_version(s["order_id"])
        deleted = s[ACTION] == "DELETE"
        if h and (deleted or (h["status"], h["amount"]) != (s["status"], s["amount"])):
            h |= {"is_current": False, "valid_to": run_at if deleted else s["changed_at"]}
    for s in rows:
        if s[ACTION] == "INSERT" and not open_version(s["order_id"]):
            history.append(
                {k: s[k] for k in ("order_id", "status", "amount")}
                | {"valid_from": s["changed_at"], "valid_to": None, "is_current": True}
            )


def apply_mirror(changes: list[Row], targets: dict[str, Any]) -> None:
    """The mirror task on the production board: one log position per order, deletes included.

    targets["mirror"] is raw.orders, targets["versions"] is raw.order_versions. One transaction:
    drop positions at or below the stored one, delete or upsert the row, store the position.
    """
    newest: dict[int, Row] = {}
    for c in sorted(changes, key=lambda c: c["log_position"]):
        newest[c["order_id"]] = c
    for key, c in newest.items():
        if key in targets["versions"] and c["log_position"] <= targets["versions"][key]:
            continue
        if c["op"] == "delete":
            targets["mirror"].pop(key, None)
        else:
            targets["mirror"][key] = {k: v for k, v in c.items() if k not in ("op", "log_position")}
        targets["versions"][key] = c["log_position"]


def apply_log(records: list[Row], targets: dict[str, Any], *, mark_deletes: bool = True) -> None:
    """Shape B: highest source_version per key; apply only when higher than the stored one."""
    best: dict[int, Row] = {}
    seen: dict[tuple[int, int], tuple[Any, ...]] = {}
    for r in records:
        content = (r["op"], r["status"], r["amount"])
        if seen.setdefault((r["order_id"], r["source_version"]), content) != content:
            raise ProcedureError(
                f"order {r['order_id']} version {r['source_version']} has two contents"
            )
        if r["order_id"] not in best or r["source_version"] > best[r["order_id"]]["source_version"]:
            best[r["order_id"]] = r
    orders: dict[int, Row] = targets["orders"]
    for key, r in best.items():
        if key in orders and r["source_version"] <= orders[key]["source_version"]:
            continue
        if r["op"] == "delete" and not mark_deletes:
            orders.pop(key, None)
            continue
        orders[key] = {
            "order_id": key,
            "status": r["status"],
            "source_version": r["source_version"],
            "is_deleted": r["op"] == "delete",
        }


def row_hash(row: Row) -> str:
    content = [row[k] for k in ("effective_at", "name", "capacity", "zone", "is_active")]
    return hashlib.sha256(json.dumps(content).encode()).hexdigest()[:12]


def version_start(row: Row, run_at: str) -> str:
    """The app's time of the change, not `run_at`, which is only when the task saw it."""
    return row["effective_at"]


def apply_stations(
    records: list[Row], targets: dict[str, Any], run_at: str, *, fail: bool = False
) -> None:
    """m4-streams.md: guard, one record per station, hold, close, insert, names, state."""
    check_keys(records, "station_id")
    records = latest(records, "station_id")
    dim: list[Row] = targets["dim"]
    state: dict[str, Row] = targets["state"]
    held: list[Row] = targets["held"]

    def current(station: str) -> Row | None:
        return next((v for v in dim if v["station_id"] == station and v["is_current"]), None)

    def versioned(row: Row) -> tuple[Any, ...]:
        return row["capacity"], row["zone"], row["is_active"]

    def key(row: Row) -> Row:
        return {
            "station_id": row["station_id"],
            "source_version": row["source_version"],
            "row_hash": row_hash(row),
        }

    def newer(row: Row) -> bool:
        stored = state.get(row["station_id"])
        return stored is None or row["source_version"] > stored["source_version"]

    # Held first.
    for r in records:
        stored, now = state.get(r["station_id"]), current(r["station_id"])
        reason = None
        if r[ACTION] == "DELETE":
            reason = "hard_delete"
        elif stored and r["source_version"] == stored["source_version"]:
            reason = "conflict" if row_hash(r) != stored["row_hash"] else None
        elif now and newer(r) and versioned(r) != versioned(now):
            reason = "late_change" if r["effective_at"] <= now["valid_from"] else None
        if reason:
            held.append(key(r) | {"reason": reason})
    refused = [{k: h[k] for k in ("station_id", "source_version", "row_hash")} for h in held]
    accepted = [r for r in records if r[ACTION] == "INSERT" and newer(r) and key(r) not in refused]
    # Close.
    for r in accepted:
        now = current(r["station_id"])
        if now and versioned(r) != versioned(now):
            now |= {"is_current": False, "valid_to": version_start(r, run_at)}
    if fail:
        raise ProcedureError("injected failure after the close")
    # Insert.
    for r in accepted:
        if not current(r["station_id"]):
            dim.append(
                {k: r[k] for k in ("station_id", "name", "capacity", "zone", "is_active")}
                | {"valid_from": version_start(r, run_at), "valid_to": None, "is_current": True}
            )
    for r in accepted:
        for v in dim:  # type 1 name, on every version
            if v["station_id"] == r["station_id"]:
                v["name"] = r["name"]
        state[r["station_id"]] = key(r)  # last


def apply_station_log(records: list[Row], targets: dict[str, Any], run_at: str) -> None:
    """The change-log path: queue every version in station_pending, apply only the next in line.

    Snowpipe does not keep file order, so a higher version waits until the ones before it are
    applied. A delete is read from the event's "op" (each log record is an INSERT) and held.
    """
    state, held, pending = targets["state"], targets["held"], targets["pending"]

    def hold(row: Row, reason: str) -> None:
        held.append(
            {k: row[k] for k in ("station_id", "source_version")}
            | {"row_hash": row_hash(row), "reason": reason}
        )

    for r in records:
        place = (r["station_id"], r["source_version"])
        stored = state.get(r["station_id"])
        if r["op"] == "delete":
            hold(r, "hard_delete")
        elif place in pending:
            if row_hash(pending[place]) != row_hash(r):
                hold(r, "conflict")
        elif stored is None or r["source_version"] > stored["source_version"]:
            pending[place] = r
        elif r["source_version"] == stored["source_version"] and row_hash(r) != stored["row_hash"]:
            hold(r, "conflict")

    def next_version(station: str) -> int:
        return state[station]["source_version"] + 1 if station in state else 1

    for station in sorted({s for s, _ in pending}):
        while row := pending.pop((station, next_version(station)), None):
            apply_stations([row | {ACTION: "INSERT"}], targets, run_at)
    # What the alert job reads: the version each waiting station still needs.
    targets["gap"] = [next_version(s) for s in sorted({s for s, _ in pending})]
