"""A decoder for the pgoutput logical replication messages, protocol version 1.

PostgreSQL 19 documents the formats in "Logical Replication Message Formats" (protocol chapter).
Only what a non-streamed version 1 stream holds: Begin, Commit, Relation, Insert, Update, Delete,
Truncate, Message, Type and Origin. Values arrive in text format; an unchanged TOASTed value ('u')
carries no value at all, so the decoder lists its column instead of inventing one. A message kind
outside that list stops the decoder: a change it cannot read must never be skipped.
"""

import struct
from dataclasses import dataclass, field

# Byte1 kinds of a TupleData column.
NULL, UNCHANGED_TOAST, TEXT, BINARY = b"n", b"u", b"t", b"b"


@dataclass(frozen=True)
class Relation:
    oid: int
    namespace: str
    name: str
    replica_identity: str  # relreplident: d default, f full, i index, n nothing
    columns: tuple[str, ...]
    key: tuple[str, ...]


@dataclass(frozen=True)
class Tuple:
    """One row image: column -> text, None for NULL. `unchanged` lists 'u' columns."""

    values: dict[str, str | None]
    unchanged: tuple[str, ...] = ()


@dataclass(frozen=True)
class Message:
    """A pg_logical_emit_message record: in its transaction, or on its own if not transactional."""

    lsn: int
    transactional: bool
    prefix: str
    content: str


@dataclass(frozen=True)
class Change:
    kind: str  # "insert", "update", "delete" or "truncate"
    relation: str
    new: Tuple | None
    old: Tuple | None
    old_kind: str | None  # "K" key, "O" old tuple, None when absent


@dataclass
class Transaction:
    final_lsn: int  # Begin: the final LSN of the transaction
    xid: int
    messages: list[str] = field(default_factory=lambda: list[str]())
    changes: list[Change] = field(default_factory=lambda: list[Change]())
    relations: list[Relation] = field(default_factory=lambda: list[Relation]())
    logical_messages: list[tuple[str, str]] = field(default_factory=lambda: list[tuple[str, str]]())
    commit_lsn: int | None = None
    end_lsn: int | None = None
    truncate_options: int = 0  # Truncate option bits: 1 CASCADE, 2 RESTART IDENTITY


class Reader:
    def __init__(self, data: bytes) -> None:
        self.data, self.at = data, 0

    def take(self, fmt: str) -> int:
        (value,) = struct.unpack_from(fmt, self.data, self.at)
        self.at += struct.calcsize(fmt)
        return int(value)

    def byte(self) -> bytes:
        self.at += 1
        return self.data[self.at - 1 : self.at]

    def string(self) -> str:
        end = self.data.index(b"\0", self.at)
        text = self.data[self.at : end].decode("utf-8")
        self.at = end + 1
        return text

    def raw(self, length: int) -> bytes:
        self.at += length
        return self.data[self.at - length : self.at]


def tuple_data(r: Reader, columns: tuple[str, ...]) -> Tuple:
    count = r.take(">h")
    values: dict[str, str | None] = {}
    unchanged: list[str] = []
    for name in columns[:count]:
        kind = r.byte()
        if kind == NULL:
            values[name] = None
        elif kind == UNCHANGED_TOAST:  # the value did not change and is not sent
            values[name] = None
            unchanged.append(name)
        elif kind in (TEXT, BINARY):
            values[name] = r.raw(r.take(">i")).decode("utf-8")
        else:
            raise ValueError(f"unknown TupleData kind {kind!r}")
    return Tuple(values, tuple(unchanged))


class Decoder:
    """Keeps the Relation messages it has seen, as the protocol asks of a client."""

    def __init__(self) -> None:
        self.relations: dict[int, Relation] = {}
        self.open: Transaction | None = None
        self.done: list[Transaction] = []
        self.outside: list[Message] = []  # non-transactional logical messages, in stream order

    def feed(self, data: bytes) -> None:
        r = Reader(data)
        kind = r.byte().decode()
        if kind == "B":
            if self.open is not None:
                raise ValueError("Begin inside a transaction")
            final_lsn, _timestamp, xid = r.take(">Q"), r.take(">q"), r.take(">I")
            self.open = Transaction(final_lsn, xid)
        tx = self.open
        if kind == "M":
            message = self.message(r)
            if tx is None:  # not transactional: sent on its own, as soon as it is decoded
                if message.transactional:
                    raise ValueError("a transactional message outside a transaction")
                self.outside.append(message)
                return
            tx.logical_messages.append((message.prefix, message.content))
        if tx is None:
            raise ValueError(f"message {kind!r} outside a transaction")
        tx.messages.append(kind)
        if kind == "R":
            relation = self.relation(r)
            self.relations[relation.oid] = relation
            tx.relations.append(relation)
        elif kind in "IUD":
            tx.changes.append(self.change(kind, r))
        elif kind == "T":
            count, tx.truncate_options = r.take(">i"), r.take(">b")
            for _ in range(count):
                relation = self.relations[r.take(">I")]
                name = f"{relation.namespace}.{relation.name}"
                tx.changes.append(Change("truncate", name, None, None, None))
        elif kind == "Y":  # a data type's name, for a column of a non-built-in type
            _oid, _namespace, _name = r.take(">I"), r.string(), r.string()
        elif kind == "O":  # the origin of a transaction that was itself replicated
            _origin_lsn, _origin = r.take(">Q"), r.string()
        elif kind == "C":
            _flags, tx.commit_lsn, tx.end_lsn = r.take(">b"), r.take(">Q"), r.take(">Q")
            self.done.append(tx)
            self.open = None
        elif kind not in "BM":
            raise ValueError(f"unknown message kind {kind!r}")

    @staticmethod
    def message(r: Reader) -> Message:
        flags, lsn, prefix = r.take(">b"), r.take(">Q"), r.string()
        # Any session may write any bytes: never let a foreign message stop the decoder.
        content = r.raw(r.take(">i")).decode("utf-8", errors="replace")
        return Message(lsn, bool(flags & 1), prefix, content)

    @staticmethod
    def relation(r: Reader) -> Relation:
        oid, namespace, name = r.take(">I"), r.string(), r.string()
        identity = r.byte().decode()
        columns: list[str] = []
        key: list[str] = []
        for _ in range(r.take(">h")):
            flags, column = r.take(">b"), r.string()
            _type, _typmod = r.take(">I"), r.take(">i")
            columns.append(column)
            if flags & 1:
                key.append(column)
        return Relation(oid, namespace, name, identity, tuple(columns), tuple(key))

    def change(self, kind: str, r: Reader) -> Change:
        relation = self.relations[r.take(">I")]
        name = f"{relation.namespace}.{relation.name}"
        columns = relation.columns
        old: Tuple | None = None
        old_kind: str | None = None
        part = r.byte().decode()
        if part in "KO":
            old_kind, old = part, tuple_data(r, columns)
            if kind == "U":
                part = r.byte().decode()
        new = tuple_data(r, columns) if part == "N" else None
        word = {"I": "insert", "U": "update", "D": "delete"}[kind]
        return Change(word, name, new, old, old_kind)


def stream(messages: list[bytes]) -> Decoder:
    """Feed every message: whole transactions, and any message sent on its own."""
    decoder = Decoder()
    for data in messages:
        decoder.feed(data)
    if decoder.open is not None:
        raise ValueError("the stream ended inside a transaction")
    return decoder


def decode(messages: list[bytes]) -> list[Transaction]:
    """Whole transactions, in the order the slot sent them."""
    return stream(messages).done
