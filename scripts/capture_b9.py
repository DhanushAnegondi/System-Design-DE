"""B9 log-based CDC: a real run of PostgreSQL logical decoding, read and merged by a small consumer.

`uv run python scripts/capture_patterns.py b9` starts sql/b9/compose.yml (project sdde-log-cdc, its
own loopback port), runs the steps of content/claims/b9.md and writes data/b9/captured/capture.json.

The consumer is this script. It creates the slot on a replication connection with an exported
snapshot, copies the table under that snapshot, then reads the pgoutput stream with
pg_logical_slot_peek_binary_changes, decodes it (src/sdde/pgoutput.py), merges each batch into
DuckDB by commit LSN (sql/b9/cards.sql) and only after that commit calls
pg_replication_slot_advance.

The merge section is computed from the recorded transactions alone, so `--merge-only` rewrites it
without Docker, byte for byte. `--mutate` writes results/b9/mutant-b9.json, whose merge has no LSN
guard and no unchanged-TOAST rule; B9_CAPTURE=<that file> must fail tests/test_b9.py.

B9_PROJECT and B9_PORT run the capture under another compose project and loopback port.
"""

import hashlib
import json
import os
import re
import subprocess
import sys
from collections.abc import Callable
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path
from typing import Any, LiteralString, cast

import duckdb
import psycopg
from psycopg.rows import dict_row

from sdde.pgoutput import Message, Transaction, Tuple, stream

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "sql" / "b9"
OUT = ROOT / "data" / "b9" / "captured" / "capture.json"
MUTANT = ROOT / "results" / "b9" / "mutant-b9.json"
PROJECT = os.environ.get("B9_PROJECT", "sdde-log-cdc")
PORT = os.environ.get("B9_PORT", "55493")
COMPOSE = ("docker", "compose", "--file", str(SQL / "compose.yml"), "--project-name", PROJECT)
DSN = f"host=127.0.0.1 port={PORT} user=sdde dbname=sdde"
SLOT, PUBLICATION, TABLE = "orders_slot", "orders_pub", "public.orders"
CLICK_ROWS = {"idle": 40_000, "open": 40_000, "stall_1": 100_000, "stall_2": 20_000}
# Each order as orders.csv holds it: customer, amount, currency.
ORDERS = {
    "ord_4821": ("cus_021", "237.51", "USD"),
    "ord_4822": ("cus_035", "55.27", "USD"),
    "ord_4823": ("cus_019", "45.01", "USD"),
    "ord_4824": ("cus_032", "45.88", "USD"),
    "ord_4825": ("cus_024", "475.72", "USD"),
    "ord_4826": ("cus_026", "80.82", "USD"),
    "ord_4828": ("cus_011", "45.01", "USD"),
}
RESNAPSHOT_BATCH = 5
MIB = 1024 * 1024
BEAT_LIMIT = 5  # beats after a record of running transactions, before the run gives up
# The consumer's own columns in the raw change table; every other column is the source's.
META = ("batch", "commit_lsn", "seq", "op", "u_filled")

Row = dict[str, Any]
# Parameters bound on the client: SET TRANSACTION SNAPSHOT takes no server-side parameter.
CLIENT = cast("type[psycopg.Cursor[Row]]", psycopg.ClientCursor)


class CaptureError(Exception):
    """The run did not do what the page says it does."""


def steps(path: Path) -> dict[str, str]:
    """The statements of a file by step name, as the file holds them."""
    parts = re.split(r"^-- step: (\w+)\n", path.read_text("utf-8"), flags=re.M)[1:]
    return {parts[i]: parts[i + 1].strip() for i in range(0, len(parts), 2)}


def position(text: str) -> int:
    """A pg_lsn written as high/low hexadecimal, as a byte position."""
    high, low = text.split("/")
    return (int(high, 16) << 32) + int(low, 16)


def lsn_text(value: int) -> str:
    return f"{value >> 32:X}/{value & 0xFFFFFFFF:08X}"  # as PostgreSQL 19 prints a pg_lsn


def compose(*args: str) -> None:
    if subprocess.run([*COMPOSE, *args]).returncode:
        raise CaptureError(f"docker compose {' '.join(args)} failed")


def invoice(value: Any) -> Any:
    """The 13,200-character invoice as its length and digest; anything else as it came."""
    if not isinstance(value, str) or len(value) < 1000:
        return value
    return f"{len(value)} chars, sha256 {hashlib.sha256(value.encode()).hexdigest()[:12]}"


def image(t: Tuple | None) -> Row | None:
    if t is None:
        return None
    values = {k: invoice(v) if k == "invoice" else v for k, v in t.values.items()}
    return {"values": values, "unchanged": list(t.unchanged)}


def transaction(tx: Transaction) -> Row:
    """A decoded transaction as the capture keeps it."""
    assert tx.commit_lsn is not None and tx.end_lsn is not None
    return {
        "xid": tx.xid,
        "final_lsn": lsn_text(tx.final_lsn),
        "commit_lsn": lsn_text(tx.commit_lsn),
        "end_lsn": lsn_text(tx.end_lsn),
        "messages": "".join(tx.messages),
        "relations": [
            {
                "name": f"{r.namespace}.{r.name}",
                "replica_identity": r.replica_identity,
                "columns": list(r.columns),
                "key": list(r.key),
            }
            for r in tx.relations
        ],
        "changes": [
            {
                "kind": c.kind,
                "relation": c.relation,
                "old_kind": c.old_kind,
                "old": image(c.old),
                "new": image(c.new),
            }
            for c in tx.changes
        ],
        "logical_messages": [list(m) for m in tx.logical_messages],
    }


def alone(messages: list[Message]) -> list[Row]:
    """Logical messages sent outside any transaction, as the capture keeps them."""
    return [{"lsn": lsn_text(m.lsn), "prefix": m.prefix, "content": m.content} for m in messages]


def text(value: Any) -> str | None:
    """A value as pgoutput sends it in text format: a string, or None for NULL."""
    return None if value is None else str(value)


class Source:
    def __init__(self) -> None:
        self.db = psycopg.Connection[Row].connect(
            DSN, autocommit=True, row_factory=dict_row, cursor_factory=CLIENT
        )
        self.sql = steps(SQL / "source.sql")

    def statements(self, name: str) -> list[LiteralString]:
        text = "\n".join(line for line in self.sql[name].splitlines() if not line.startswith("--"))
        parts = filter(None, (part.strip() for part in text.split(";\n")))
        return [cast("LiteralString", part.rstrip(";")) for part in parts]

    def run(self, name: str, params: Row | None = None) -> list[Row]:
        """Each statement of the step in turn; the rows of the last that returned any."""
        rows: list[Row] = []
        for sql in self.statements(name):
            cursor = self.db.execute(sql, params if "%(" in sql else None)
            if cursor.description:
                rows = cursor.fetchall()
        return rows

    def slot(self) -> Row:
        rows = self.run("slot")
        if not rows:
            raise CaptureError(f"no replication slot {SLOT}")
        return rows[0]

    def current(self) -> int:
        row = self.db.execute("SELECT pg_current_wal_lsn()::text AS lsn").fetchone()
        assert row
        return position(row["lsn"])

    def peek(self) -> tuple[list[Row], list[Row]]:
        """Every transaction past the slot's confirmed position, decoded, and any message sent on
        its own. Consumes nothing."""
        decoder = stream([bytes(r["data"]) for r in self.run("peek")])
        return [transaction(t) for t in decoder.done], alone(decoder.outside)

    def advance(self, txs: list[Row]) -> str:
        """Confirm the end of the last transaction: the slot will not send these again."""
        return self.run("advance", {"upto": txs[-1]["end_lsn"]})[0]["end_lsn"]

    def beat(self) -> list[Row]:
        """One heartbeat: write it, read it, confirm it."""
        self.run("heartbeat")
        txs, _ = self.peek()
        self.advance(txs)
        return txs

    def release(self) -> tuple[Row, int]:
        """Log the running transactions, then beat until the slot holds under 1 MiB."""
        self.run("log_running")
        for beats in range(1, BEAT_LIMIT + 1):
            self.beat()
            if (slot := self.slot())["retained_bytes"] < MIB:
                return slot, beats
        raise CaptureError(f"the WAL was never released: {self.slot()}")

    def create_slot(self) -> tuple[psycopg.Connection[Row], Row]:
        """CREATE_REPLICATION_SLOT on a replication connection. The exported snapshot lives as long
        as that connection stays open and idle, so it is returned open."""
        repl = psycopg.Connection[Row].connect(
            DSN + " replication=database", autocommit=True, row_factory=dict_row
        )
        result = repl.pgconn.exec_(self.sql["create_slot"].splitlines()[-1].encode())
        if result.status != psycopg.pq.ExecStatus.TUPLES_OK:
            raise CaptureError(f"CREATE_REPLICATION_SLOT failed: {result.error_message!r}")
        names = [(result.fname(i) or b"").decode() for i in range(result.nfields)]
        values = [(result.get_value(0, i) or b"").decode() for i in range(result.nfields)]
        return repl, dict(zip(names, values, strict=True))

    def copy(self, snapshot: str) -> list[Row]:
        """Every column of every row under the exported snapshot, as text."""
        rows = self.run("snapshot_read", {"snapshot": snapshot})
        return [
            {k: text(v) for k, v in r.items()} | {"invoice": invoice(r["invoice"])} for r in rows
        ]


# The sink: DuckDB, applying one batch of decoded changes per commit.


def sink_changes(txs: list[Row]) -> list[Row]:
    """Each change in these transactions, in stream order, with its commit LSN."""
    out: list[Row] = []
    for tx in txs:
        for c in tx["changes"]:
            if c["relation"] != TABLE:  # never skip a change silently
                raise ValueError(f"a change to {c['relation']}, which this consumer does not merge")
            out.append({"commit_lsn": position(tx["commit_lsn"])} | c)
    return out


def copied_at(consistent_point: str) -> int:
    """The commit LSN a copied row is stored at: one below the consistent point, since a commit can
    start exactly there. It is then in the stream and not in the copy, and must pass the merge's
    `s.commit_lsn <= t.commit_lsn` skip and the TRUNCATE's `t.commit_lsn < c.commit_lsn`."""
    return position(consistent_point) - 1


def snapshot_rows(batch: int, consistent_point: str, rows: list[Row]) -> list[Row]:
    at = copied_at(consistent_point)
    return [
        {"batch": batch, "commit_lsn": at, "seq": seq, "op": "snapshot", "u_filled": None} | r
        for seq, r in enumerate(rows, start=1)
    ]


def mutate(sql: dict[str, str]) -> dict[str, str]:
    """The naive sink: each batch's latest row wins, whatever the stored commit LSN."""
    guard = "when matched and s.commit_lsn <= t.commit_lsn then do nothing\n"
    assert guard in sql["merge"]
    return sql | {"merge": sql["merge"].replace(guard, "")}


def quoted(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


class Sink:
    def __init__(self, mutant: bool = False) -> None:
        self.text = steps(SQL / "cards.sql")
        self.sql = mutate(self.text) if mutant else self.text
        self.mutant = mutant  # and a 'u' column is written as null
        self.con = duckdb.connect()
        self.con.execute(self.sql["schema"])

    def rows(self, sql: str, params: list[Any] | None = None) -> list[Row]:
        cursor = self.con.execute(sql, params)
        names = [d[0] for d in cursor.description or []]
        return [dict(zip(names, r, strict=True)) for r in cursor.fetchall()]

    def state(self) -> list[Row]:
        return [
            {
                k: lsn_text(v) if k == "commit_lsn" else v if k == "deleted" else text(v)
                for k, v in r.items()
            }
            for r in self.rows("select * from orders order by order_id")
        ]

    def fill(self, batch: int, changes: list[Row]) -> list[Row]:
        """The batch as whole rows, in stream order. A 'u' column takes its value from the old tuple
        when one came with it (REPLICA IDENTITY FULL), else from the last change in this batch that
        sent the row, else from the row the target holds. A key change also deletes the old key."""
        known: dict[str, Row] = {}  # the last whole row this batch sent, by key
        out: list[Row] = []
        seq = {"at": -1, "n": 0}

        def emit(c: Row, op: str, values: Row, note: str | None = None) -> None:
            if c["commit_lsn"] != seq["at"]:
                seq["at"], seq["n"] = c["commit_lsn"], 0
            seq["n"] += 1
            row = {"batch": batch, "commit_lsn": c["commit_lsn"], "seq": seq["n"], "op": op}
            out.append(row | {"u_filled": note} | values)

        for c in changes:
            if c["kind"] == "truncate":
                known.clear()
                emit(c, "truncate", {"order_id": None})
                continue
            if c["kind"] == "delete":
                values = c["old"]["values"]
                known.pop(values["order_id"], None)
                emit(c, "delete", dict(values))
                continue
            values = dict(c["new"]["values"])
            key = values["order_id"]
            was = c["old"]["values"]["order_id"] if c["old"] else key
            notes: list[str] = []
            unchanged: list[str] = [] if self.mutant else c["new"]["unchanged"]
            for column in unchanged:
                old = c["old"]
                if c["old_kind"] == "O" and column not in old["unchanged"]:
                    values[column], found = old["values"][column], "the old tuple"
                elif column in known.get(was, {}):
                    values[column], found = known[was][column], "this batch"
                elif stored := self.rows("select * from orders where order_id = ?", [was]):
                    values[column], found = text(stored[0][column]), "the target"
                else:
                    raise ValueError(f"{key}: {column} came as 'u' and nothing holds it")
                notes.append(f"{column} from {found}")
            if was != key:  # the key changed: close the old key, never leave it live
                emit(c, "delete", {"order_id": was})
                known.pop(was, None)
            emit(c, c["kind"], values, ", ".join(notes) or None)
            known[key] = values
        return out

    def apply(self, batch: int, rows: list[Row], reconcile_at: int | None = None) -> Row:
        """One batch in one DuckDB transaction; new columns first, then the rows, then the merge."""
        con = self.con
        con.execute("begin")
        have = {r["column_name"] for r in self.rows("select column_name from (describe changes)")}
        columns = list(dict.fromkeys(c for r in rows for c in r))
        added = [c for c in columns if c not in have]
        for column in added:
            con.execute(self.sql["add_column"].replace("{column}", quoted(column)))
        if rows:
            marks = ", ".join("?" * len(columns))
            con.executemany(
                f"insert into changes ({', '.join(map(quoted, columns))}) values ({marks})",
                [[r.get(c) for c in columns] for r in rows],
            )
        con.execute(self.sql["latest"], {"batch": batch})
        kinds = con.execute(
            "select count(*) filter (where t.order_id is null and not s.deleted),"
            " count(*) filter (where t.order_id is not null and s.commit_lsn > t.commit_lsn),"
            " count(*) filter (where t.order_id is not null and s.commit_lsn <= t.commit_lsn)"
            " from latest s left join orders t using (order_id)"
        ).fetchone()
        assert kinds
        con.execute(self.sql["merge"])
        truncated = con.execute(self.sql["truncate"], {"batch": batch}).fetchone()
        assert truncated
        entry: Row = {
            "batch": batch,
            "records": len(rows),
            "latest": int(kinds[0] + kinds[1] + kinds[2]),
            "inserted": kinds[0],
            "applied": kinds[1],
            "skipped": kinds[2],
            "truncated": int(truncated[0]),
            "added_columns": added,
            "filled": [f"{r['order_id']}: {r['u_filled']}" for r in rows if r.get("u_filled")],
        }
        if reconcile_at is not None:
            entry["before_reconcile"] = self.state()
            con.execute(self.sql["reconcile"], {"batch": batch, "snapshot_lsn": reconcile_at})
        con.execute("commit")
        return entry | {"orders": self.state()}

    def stream(self, batch: int, txs: list[Row]) -> Row:
        return self.apply(batch, self.fill(batch, sink_changes(txs)))


# The run. The steps that make batch 2, in the order they were streamed.
STREAMED = ("insert", "update", "delete", "toast", "full", "transaction", "schema")


def scenario(source: Source, sink: Sink) -> tuple[list[Row], list[Row]]:
    """Needs the PostgreSQL of sql/b9/compose.yml running and empty."""
    source.run("setup")
    for order_id in ("ord_4821", "ord_4822", "ord_4823"):
        source.run("insert", order(order_id, "placed"))
    source.run("attach_invoice", {"order_id": "ord_4823"})
    out: list[Row] = []
    batches: list[Row] = []
    seen: set[str] = set()

    def step(name: str, txs: list[Row], slot: Row | None, **more: Any) -> None:
        out.append(
            {"id": name, "transactions": txs, "source": source.run("source_rows"), "slot": slot}
            | more
        )

    def fresh() -> list[Row]:
        """The transactions a peek returns that no earlier step recorded."""
        new, _ = source.peek()
        new = [t for t in new if t["commit_lsn"] not in seen]
        seen.update(t["commit_lsn"] for t in new)
        return new

    def record(batch: int, kind: str, name: str) -> None:
        batches.append({"batch": batch, "kind": kind, "step": name})

    # 1. The slot and an exported snapshot; an insert commits while the copy runs.
    repl, created = source.create_slot()
    try:
        source.run("insert", order("ord_4824", "placed"))
        copied = source.copy(created["snapshot_name"])
        now = source.run("count_now")[0]["orders"]
    finally:
        repl.close()
    point = created["consistent_point"]
    sink.apply(1, snapshot_rows(1, point, copied))
    record(1, "snapshot", "snapshot")
    step(
        "snapshot",
        [],
        source.slot(),
        created={k: created[k] for k in ("slot_name", "consistent_point", "output_plugin")},
        snapshot_rows=copied,
        rows_now=now,
        publication=source.run("publication"),
    )

    # 2. The stream, one transaction a step, under REPLICA IDENTITY DEFAULT. Peeks consume nothing.
    step("insert", fresh(), source.slot())
    source.run("set_status", {"order_id": "ord_4821", "status": "paid"})
    step("update", fresh(), source.slot())
    source.run("delete", {"order_id": "ord_4822"})
    step("delete", fresh(), source.slot())
    source.run("set_status", {"order_id": "ord_4823", "status": "paid"})
    step("toast", fresh(), source.slot())

    # 3. REPLICA IDENTITY FULL: the old row travels with the update.
    source.run("replica_identity_full")
    source.run("set_status", {"order_id": "ord_4824", "status": "paid"})
    step("full", fresh(), source.slot())

    # 4. Two changes in one transaction: one Begin, one Commit.
    refund = {"refund": "refunded", "refunded": "ord_4821"}
    source.run("transaction", order("ord_4825", "placed") | refund)
    step("transaction", fresh(), source.slot())

    # 5. A new column with a default: nothing for the ALTER, nor for the rows it gave a value; a new
    # Relation message before the next change.
    source.run("add_column")
    source.run("set_status_channel", {"order_id": "ord_4825", "status": "paid", "channel": "app"})
    step("schema", fresh(), source.slot())

    # 6. The consumer: one batch of everything since the snapshot, merged, then confirmed.
    held, _ = source.peek()
    if [t["commit_lsn"] for t in held] != sorted(seen, key=position):
        raise CaptureError(f"the batch is not the streamed transactions: {held}")
    before = source.slot()
    sink.stream(2, held)
    record(2, "stream", "merge")
    advanced = source.advance(held)
    step("merge", [], source.slot(), slot_before_advance=before, advanced_to=advanced)

    # 7. Merged and committed, then the consumer dies before pg_replication_slot_advance.
    source.run("set_status", {"order_id": "ord_4823", "status": "shipped"})
    source.run("set_status", {"order_id": "ord_4824", "status": "shipped"})
    backlog = fresh()
    sink.stream(3, backlog)
    record(3, "stream", "crash")
    step("crash", backlog, source.slot())

    # 8. A new consumer peeks again: the same transactions, the same LSNs. The merge skips them.
    again, _ = source.peek()
    if again != backlog:
        raise CaptureError(f"not the crash batch sent again: {again}")
    sink.stream(4, again)
    record(4, "stream", "redeliver")
    advanced = source.advance(again)
    step("redeliver", again, source.slot(), advanced_to=advanced)

    # 9. Busy traffic on a table outside the publication: nothing to read, nothing to confirm.
    before = source.slot()
    source.run("clicks", {"rows": CLICK_ROWS["idle"]})
    end = source.current()
    idle, _ = source.peek()
    after = source.slot()
    if idle or after["confirmed_flush_lsn"] != before["confirmed_flush_lsn"]:
        raise CaptureError(f"the idle slot moved or sent something: {before} -> {after}, {idle}")
    step("idle", [], after, slot_before_writes=before, peeked=len(idle))

    # 10. A heartbeat: a transactional logical message, which the consumer reads and confirms. The
    # confirmed position moves at once; restart_lsn, and the WAL with it, only once the decoder has
    # read a record of the running transactions written after the clicks.
    beat = source.run("heartbeat")[0]["lsn"]
    beats, _ = source.peek()
    advanced = source.advance(beats)
    first = source.slot()
    if position(first["confirmed_flush_lsn"]) < end or first["retained_bytes"] < MIB:
        raise CaptureError(f"not a confirmed slot that still holds the clicks: {first}")
    released, count = source.release()
    step(
        "heartbeat",
        beats,
        released,
        message_lsn=beat,
        advanced_to=advanced,
        slot_after_first=first,
        beats_after_record=count,
    )

    # 11. A transaction left open on a second connection: the slot holds the WAL since it began,
    # however often the consumer confirms. Released once it commits.
    before = source.slot()
    other = psycopg.Connection[Row].connect(DSN, row_factory=dict_row)
    try:
        for sql in source.statements("open_insert"):
            other.execute(sql)
        source.run("clicks", {"rows": CLICK_ROWS["open"]})
        sessions = source.run("open_sessions")
        source.run("log_running")
        source.beat()
        kept = source.slot()
        if kept["retained_bytes"] < 10 * MIB:
            raise CaptureError(f"the open transaction did not hold the WAL: {kept}")
        other.commit()
    finally:
        other.close()
    released, count = source.release()
    step(
        "open",
        [],
        released,
        slot_before_writes=before,
        slot_while_open=kept,
        sessions=sessions,
        beats_after_record=count,
    )

    # 12. The consumer stops, with a cap on retained WAL: the slot falls behind, then is lost.
    stop = source.slot()
    source.run("set_status", {"order_id": "ord_4825", "status": "shipped"})
    source.run("delete", {"order_id": "ord_4824"})
    source.run("keep_size")
    source.run("reload")
    readings = [await_slot(source, lambda s: s["safe_wal_size"] is not None)]
    source.run("clicks", {"rows": CLICK_ROWS["stall_1"]})
    readings.append(source.slot())
    extra = 0
    while (over := source.slot())["wal_status"] == "reserved":
        if extra == 20:
            raise CaptureError(f"the slot never passed the cap: {over}")
        source.run("clicks", {"rows": CLICK_ROWS["stall_2"]})
        extra += 1
    readings.append(over)
    source.run("checkpoint")
    readings.append(source.slot())
    if readings[-1]["wal_status"] != "lost":
        raise CaptureError(f"the slot was not invalidated: {readings}")
    step("stall", [], readings[-1], slot_at_stop=stop, readings=readings, extra_batches=extra)

    # 13. The consumer comes back: the lost slot refuses to decode.
    try:
        source.peek()
        refused: Row = {"sqlstate": None}
    except psycopg.Error as exc:
        refused = {
            "sqlstate": exc.sqlstate,
            "message": exc.diag.message_primary,
            "detail": exc.diag.message_detail,
        }
    source.run("drop_slot")
    step("lost", [], None, peek=refused)

    # 14. A new slot, a new snapshot of every column, then reconcile: a key missing from it was
    # deleted meanwhile.
    repl, created = source.create_slot()
    try:
        copied = source.copy(created["snapshot_name"])
    finally:
        repl.close()
    point = created["consistent_point"]
    sink.apply(5, snapshot_rows(5, point, copied), reconcile_at=copied_at(point))
    record(5, "snapshot", "resnapshot")
    step(
        "resnapshot",
        [],
        source.slot(),
        created={k: created[k] for k in ("slot_name", "consistent_point", "output_plugin")},
        snapshot_rows=copied,
    )

    # 15. One batch under REPLICA IDENTITY DEFAULT: an invoice set and then left 'u', twice, a key
    # change of a row the target holds, and another application's message sent on its own.
    source.run("replica_identity_default")
    source.run("insert", order("ord_4826", "placed"))
    source.run("attach_invoice", {"order_id": "ord_4826"})
    source.run("set_status", {"order_id": "ord_4826", "status": "paid"})
    source.run("new_invoice", {"order_id": "ord_4823"})
    source.run("set_status", {"order_id": "ord_4823", "status": "delivered"})
    foreign = source.run("foreign_message")[0]["lsn"]
    source.run("change_key", {"order_id": "ord_4823", "new_id": "ord_4827"})
    cases, passed = source.peek()
    if [m["prefix"] for m in passed] != ["audit"]:
        raise CaptureError(f"not the one foreign message: {passed}")
    sink.stream(6, cases)
    record(6, "stream", "cases")
    advanced = source.advance(cases)
    step("cases", cases, source.slot(), outside=passed, message_lsn=foreign, advanced_to=advanced)

    # 16. TRUNCATE, then an insert, in one transaction.
    source.run("truncate", order("ord_4828", "placed"))
    gone, _ = source.peek()
    sink.stream(7, gone)
    record(7, "stream", "truncate")
    advanced = source.advance(gone)
    step("truncate", gone, source.slot(), advanced_to=advanced)

    # 17. A table with no primary key in the publication: inserts work, updates fail at the source.
    source.run("no_key_table")
    try:
        source.run("no_key_update")
        failed: Row = {"sqlstate": None}
    except psycopg.Error as exc:
        failed = {"sqlstate": exc.sqlstate, "message": exc.diag.message_primary}
    step("no_key", [], None, update=failed)
    return out, batches


def await_slot(source: Source, done: Callable[[Row], bool], limit: int = 120) -> Row:
    """pg_reload_conf only signals the server: poll until the slot shows the change."""
    for _ in range(limit):
        if done(reading := source.slot()):
            return reading
        source.db.execute("SELECT pg_sleep(0.5)")
    raise CaptureError(f"the replication slot never got there: {source.slot()}")


def order(order_id: str, status: str) -> Row:
    customer, amount, currency = ORDERS[order_id]
    return {
        "order_id": order_id,
        "customer_id": customer,
        "amount": amount,
        "currency": currency,
        "status": status,
    }


# Offline: the same batches from the recorded transactions, then a replay of batch 2.


def merge(run: Row, mutant: bool = False) -> Row:
    sink = Sink(mutant)
    by_id = {s["id"]: s for s in run["steps"]}
    replay = len(run["batches"]) + 1
    plan: list[Row] = [*run["batches"], {"batch": replay, "kind": "replay", "step": "merge"}]
    batches: list[Row] = []
    for entry in plan:
        batch, s = entry["batch"], by_id[entry["step"]]
        if entry["kind"] == "snapshot":
            point = s["created"]["consistent_point"]
            at = copied_at(point) if batch == RESNAPSHOT_BATCH else None
            result = sink.apply(batch, snapshot_rows(batch, point, s["snapshot_rows"]), at)
        elif entry["step"] == "merge":
            result = sink.stream(batch, [t for n in STREAMED for t in by_id[n]["transactions"]])
        else:
            result = sink.stream(batch, s["transactions"])
        batches.append({"steps": entry["step"], "replay": entry["kind"] == "replay"} | result)
    history = sink.con.execute(
        "select count(*), count(distinct (order_id, commit_lsn, seq)) from changes"
        " where op <> 'snapshot' and batch < $replay",
        {"replay": replay},
    ).fetchone()
    assert history
    return {
        "sql": sink.text,
        "duckdb": duckdb.__version__,
        "batches": batches,
        "append_only": {"rows": history[0], "distinct_changes": history[1]},
    } | (
        {}
        if mutant
        # The same batches through a merge with no LSN guard and no unchanged-TOAST rule.
        else {"naive_after_replay": merge(run, mutant=True)["batches"][-1]["orders"]}
    )


def capture(source: Source) -> Row:
    server = source.db.execute("SHOW server_version").fetchone()
    assert server
    engine = [
        {"name": "postgres", "version": str(server["server_version"]).split()[0]},
        {"name": "duckdb", "version": duckdb.__version__},
        {"name": "psycopg", "version": version("psycopg")},
    ]
    settings = source.run("settings")[0]
    live = Sink()
    run_steps, batches = scenario(source, live)
    run: Row = {
        "engine": engine,
        "images": [
            line.split("image: ")[1]
            for line in (SQL / "compose.yml").read_text("utf-8").splitlines()
            if "image: " in line
        ],
        "captured": {
            "at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "script": "scripts/capture_b9.py",
            "command": "uv run python scripts/capture_patterns.py b9",
        },
        "settings_at_start": settings,
        "click_rows": CLICK_ROWS,
        "steps": run_steps,
        "batches": batches,
    }
    # What the live consumer merged must be what the recorded transactions give offline.
    if merge(run)["batches"][len(batches) - 1]["orders"] != live.state():
        raise CaptureError(f"the live sink and the offline merge differ: {live.state()}")
    return run


def write(path: Path, value: Row) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(value, indent=1) + "\n").encode("utf-8"))


def main(mutate_run: bool = False, merge_only: bool = False) -> int:
    if mutate_run or merge_only:
        run = json.loads(OUT.read_text("utf-8"))
        run["merge"] = merge(run, mutant=mutate_run)
        write(MUTANT if mutate_run else OUT, run)
        print(f"capture-b9: wrote {(MUTANT if mutate_run else OUT).relative_to(ROOT).as_posix()}")
        return 0
    try:
        compose("down", "--volumes")  # a slot left by an earlier run would change it
        try:
            compose("up", "--detach", "--wait", "--wait-timeout", "300")
            source = Source()
            run = capture(source)
            source.db.close()
        finally:
            compose("down", "--volumes")
    except (CaptureError, psycopg.Error, OSError) as exc:
        print(f"error: capture failed: {exc}", file=sys.stderr)
        return 1
    run["merge"] = merge(run)
    write(OUT, run)
    print(f"capture-b9: {len(run['steps'])} steps in {OUT.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main("--mutate" in sys.argv, "--merge-only" in sys.argv))
