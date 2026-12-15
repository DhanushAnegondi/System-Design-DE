"""B9 log-based CDC: the pgoutput decoder, and invariants of the committed run (capture_b9.py).

Expected values are worked out by hand from what each step writes (content/claims/b9.md).
`B9_CAPTURE=<file>` points the run tests at another capture: a fresh engine run must pass them,
and the mutant (`--mutate`, results/b9/mutant-b9.json) must fail the merge tests.
"""

import json
import os
import struct
import sys
from pathlib import Path
from typing import Any

import pytest

from sdde.pgoutput import Decoder, Reader, decode, stream, tuple_data

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "data" / "b9" / "captured" / "capture.json"
sys.path.insert(0, str(ROOT / "scripts"))

import capture_b9  # noqa: E402

A, B, C, D, E, F, G, H = (f"ord_482{i}" for i in range(1, 9))
STEPS = [
    "snapshot",
    "insert",
    "update",
    "delete",
    "toast",
    "full",
    "transaction",
    "schema",
    "merge",
    "crash",
    "redeliver",
    "idle",
    "heartbeat",
    "open",
    "stall",
    "lost",
    "resnapshot",
    "cases",
    "truncate",
    "no_key",
]
# The message kinds and (change, key, status) of each step's transactions.
STREAM: dict[str, list[tuple[str, list[tuple[str, str | None, str | None]]]]] = {
    "insert": [("BRIC", [("insert", D, "placed")])],
    "update": [("BUC", [("update", A, "paid")])],
    "delete": [("BDC", [("delete", B, None)])],
    "toast": [("BUC", [("update", C, "paid")])],
    "full": [("BRUC", [("update", D, "paid")])],
    "transaction": [("BIUC", [("insert", E, "placed"), ("update", A, "refunded")])],
    "schema": [("BRUC", [("update", E, "paid")])],
    "crash": [("BRUC", [("update", C, "shipped")]), ("BUC", [("update", D, "shipped")])],
    "cases": [
        ("BRIC", [("insert", F, "placed")]),
        ("BUC", [("update", F, "placed")]),
        ("BUC", [("update", F, "paid")]),
        ("BUC", [("update", C, "shipped")]),
        ("BUC", [("update", C, "delivered")]),
        ("BUC", [("update", G, "delivered")]),
    ],
    "truncate": [("BRTIC", [("truncate", None, None), ("insert", H, "placed")])],
}
COLUMNS = ["order_id", "customer_id", "amount", "currency", "status", "invoice"]
INVOICE = 300 * 44  # 300 SHA-256 digests in base64, 44 characters each
MIB = 1024 * 1024


@pytest.fixture(scope="module")
def run() -> Any:
    return json.loads(Path(os.environ.get("B9_CAPTURE", CAPTURE)).read_text(encoding="utf-8"))


def step(run: Any, name: str) -> Any:
    return next(s for s in run["steps"] if s["id"] == name)


def pos(text: str) -> int:
    return capture_b9.position(text)


# The decoder, on messages built by hand from the protocol chapter's formats.


def text(value: str) -> bytes:
    return b"t" + struct.pack(">i", len(value)) + value.encode()


def tuple_bytes(*parts: bytes) -> bytes:
    return struct.pack(">h", len(parts)) + b"".join(parts)


def relation(oid: int, identity: bytes, columns: list[tuple[str, int]]) -> bytes:
    body = struct.pack(">I", oid) + b"public\0orders\0" + identity + struct.pack(">h", len(columns))
    for name, flags in columns:
        body += struct.pack(">b", flags) + name.encode() + b"\0" + struct.pack(">Ii", 25, -1)
    return b"R" + body


def test_tuple_data_reads_text_null_and_the_unchanged_toast_marker() -> None:
    data = tuple_bytes(text("ord_1"), b"n", b"u")
    got = tuple_data(Reader(data), ("order_id", "note", "invoice"))
    assert got.values == {"order_id": "ord_1", "note": None, "invoice": None}
    assert got.unchanged == ("invoice",)


def test_a_transaction_decodes_from_begin_to_commit() -> None:
    begin = b"B" + struct.pack(">QqI", 0x0100, 0, 7)
    rel = relation(16384, b"d", [("order_id", 1), ("status", 0)])
    update = b"U" + struct.pack(">I", 16384) + b"N" + tuple_bytes(text("ord_1"), text("paid"))
    delete = b"D" + struct.pack(">I", 16384) + b"K" + tuple_bytes(text("ord_2"), b"n")
    message = b"M" + struct.pack(">bQ", 1, 0x0110) + b"beat\0" + struct.pack(">i", 2) + b"ok"
    commit = b"C" + struct.pack(">bQQq", 0, 0x0100, 0x0130, 0)
    (tx,) = decode([begin, rel, update, delete, message, commit])
    assert (tx.final_lsn, tx.xid, tx.commit_lsn, tx.end_lsn) == (0x0100, 7, 0x0100, 0x0130)
    assert tx.messages == list("BRUDMC")
    assert tx.relations[0].key == ("order_id",)
    first, second = tx.changes
    assert (first.kind, first.old_kind, first.old) == ("update", None, None)
    assert first.new is not None and first.new.values == {"order_id": "ord_1", "status": "paid"}
    assert (second.kind, second.old_kind, second.new) == ("delete", "K", None)
    assert second.old is not None and second.old.values == {"order_id": "ord_2", "status": None}
    assert tx.logical_messages == [("beat", "ok")]


def test_an_update_with_an_old_tuple_reads_both_images() -> None:
    decoder = Decoder()
    decoder.feed(b"B" + struct.pack(">QqI", 1, 0, 1))
    decoder.feed(relation(9, b"f", [("order_id", 1), ("status", 1)]))
    old, new = tuple_bytes(text("o"), text("placed")), tuple_bytes(text("o"), text("paid"))
    decoder.feed(b"U" + struct.pack(">I", 9) + b"O" + old + b"N" + new)
    change = decoder.open.changes[0] if decoder.open else None
    assert change is not None and change.old_kind == "O"
    assert change.old is not None and change.old.values["status"] == "placed"
    assert change.new is not None and change.new.values["status"] == "paid"


def test_truncate_comes_as_its_own_change_per_table() -> None:
    begin = b"B" + struct.pack(">QqI", 0x0200, 0, 9)
    rel = relation(16384, b"d", [("order_id", 1), ("status", 0)])
    truncate = b"T" + struct.pack(">ibI", 1, 2, 16384)  # one relation, RESTART IDENTITY
    commit = b"C" + struct.pack(">bQQq", 0, 0x0200, 0x0230, 0)
    (tx,) = decode([begin, rel, truncate, commit])
    assert tx.messages == list("BRTC") and tx.truncate_options == 2
    (change,) = tx.changes
    assert (change.kind, change.relation, change.new, change.old) == (
        "truncate",
        "public.orders",
        None,
        None,
    )


def test_a_message_outside_any_transaction_is_kept_apart_and_passed_over() -> None:
    # Flags 0: not transactional, sent on its own; its content need not be text at all.
    message = (
        b"M" + struct.pack(">bQ", 0, 0x0300) + b"audit\0" + struct.pack(">i", 3) + b"\xff\x00a"
    )
    begin = b"B" + struct.pack(">QqI", 0x0310, 0, 10)
    commit = b"C" + struct.pack(">bQQq", 0, 0x0310, 0x0340, 0)
    decoder = stream([message, begin, commit])
    (alone,) = decoder.outside
    assert (alone.lsn, alone.transactional, alone.prefix) == (0x0300, False, "audit")
    assert alone.content == "\ufffd\x00a"
    assert [t.messages for t in decoder.done] == [list("BC")]


def test_an_unknown_message_kind_stops_the_decoder() -> None:
    begin = b"B" + struct.pack(">QqI", 1, 0, 1)
    with pytest.raises(ValueError, match="unknown message kind 'X'"):
        decode([begin, b"X"])


def test_a_stream_cut_inside_a_transaction_is_refused() -> None:
    with pytest.raises(ValueError, match="inside a transaction"):
        decode([b"B" + struct.pack(">QqI", 1, 0, 1)])


# The run.


def test_the_stack_is_the_pinned_one(run: Any) -> None:
    engine = {e["name"]: e["version"] for e in run["engine"]}
    assert engine["postgres"].startswith("19")
    assert run["settings_at_start"]["wal_level"] == "logical"
    assert run["settings_at_start"]["max_slot_wal_keep_size"] == "-1"  # the default
    assert all("kafka" not in image for image in run["images"])


def test_each_step_streams_its_own_transactions(run: Any) -> None:
    assert [s["id"] for s in run["steps"]] == STEPS
    for name, want in STREAM.items():
        got = [
            (
                t["messages"],
                [
                    (
                        c["kind"],
                        (c["new"] or c["old"] or {"values": {"order_id": None}})["values"][
                            "order_id"
                        ],
                        c["new"]["values"]["status"] if c["new"] else None,
                    )
                    for c in t["changes"]
                ],
            )
            for t in step(run, name)["transactions"]
        ]
        assert got == want, name
    commits = [pos(t["commit_lsn"]) for n in STREAM for t in step(run, n)["transactions"]]
    assert commits == sorted(set(commits))  # commit order, each once


def test_begin_and_commit_frame_each_transaction(run: Any) -> None:
    for name in STREAM:
        for t in step(run, name)["transactions"]:
            assert t["final_lsn"] == t["commit_lsn"], name
            assert pos(t["end_lsn"]) > pos(t["commit_lsn"]), name
    (tx,) = step(run, "transaction")["transactions"]
    assert tx["messages"] == "BIUC" and len(tx["changes"]) == 2


def test_the_exported_snapshot_meets_the_stream_exactly(run: Any) -> None:
    snap = step(run, "snapshot")
    point = snap["created"]["consistent_point"]
    assert snap["created"]["output_plugin"] == "pgoutput"
    assert [r["order_id"] for r in snap["snapshot_rows"]] == [A, B, C]
    assert snap["rows_now"] == 4  # the insert of 4824 committed while the copy ran
    (insert,) = step(run, "insert")["transactions"]
    assert pos(insert["commit_lsn"]) > pos(point)
    assert snap["slot"]["confirmed_flush_lsn"] == point
    assert snap["publication"] == [{"pubname": "orders_pub", "table_name": "public.orders"}]


def test_default_identity_sends_no_old_row_on_update_and_only_the_key_on_delete(run: Any) -> None:
    (update,) = step(run, "update")["transactions"][0]["changes"]
    assert (update["old_kind"], update["old"]) == (None, None)
    (delete,) = step(run, "delete")["transactions"][0]["changes"]
    assert delete["old_kind"] == "K" and delete["new"] is None
    assert delete["old"]["values"] == dict.fromkeys(COLUMNS) | {"order_id": B}


def test_an_unchanged_toasted_invoice_comes_as_u_with_no_value(run: Any) -> None:
    snap = step(run, "snapshot")["snapshot_rows"][2]
    assert snap["invoice"].startswith(f"{INVOICE} chars, sha256 ")
    (change,) = step(run, "toast")["transactions"][0]["changes"]
    assert change["new"]["unchanged"] == ["invoice"]
    assert change["new"]["values"]["invoice"] is None
    source = next(r for r in step(run, "toast")["source"] if r["order_id"] == C)
    assert source["invoice_chars"] == INVOICE
    assert source["invoice_bytes"] == INVOICE  # not compressed: stored out of line as it is


def test_full_identity_sends_the_old_row_and_still_marks_the_new_invoice_u(run: Any) -> None:
    (full,) = step(run, "full")["transactions"][0]["changes"]
    assert full["old_kind"] == "O"
    assert full["old"]["values"]["status"] == "placed"
    assert full["old"]["values"]["customer_id"] == "cus_032"
    (rel,) = step(run, "full")["transactions"][0]["relations"]
    assert rel["replica_identity"] == "f" and rel["key"] == COLUMNS
    later = step(run, "crash")["transactions"][0]["changes"][0]
    assert later["old"]["values"]["invoice"].startswith(f"{INVOICE} chars")
    assert later["new"]["unchanged"] == ["invoice"]


def test_a_new_column_comes_in_a_new_relation_message(run: Any) -> None:
    (before,) = step(run, "full")["transactions"][0]["relations"]
    (after,) = step(run, "schema")["transactions"][0]["relations"]
    assert after["columns"] == [*before["columns"], "channel"]
    assert step(run, "schema")["transactions"][0]["changes"][0]["new"]["values"]["channel"] == "app"


def test_the_slot_advances_only_after_the_merge_commits(run: Any) -> None:
    merge = step(run, "merge")
    last = step(run, "schema")["transactions"][-1]
    assert (
        merge["slot_before_advance"]["confirmed_flush_lsn"]
        == step(run, "snapshot")["slot"]["confirmed_flush_lsn"]
    )
    assert merge["advanced_to"] == last["end_lsn"] == merge["slot"]["confirmed_flush_lsn"]


def test_a_crash_before_the_advance_sends_the_batch_again(run: Any) -> None:
    crash, again = step(run, "crash"), step(run, "redeliver")
    assert again["transactions"] == crash["transactions"]
    assert crash["slot"]["confirmed_flush_lsn"] == step(run, "merge")["slot"]["confirmed_flush_lsn"]
    assert again["advanced_to"] == crash["transactions"][-1]["end_lsn"]
    assert again["slot"]["confirmed_flush_lsn"] == again["advanced_to"]


def test_traffic_outside_the_publication_leaves_nothing_to_confirm(run: Any) -> None:
    idle = step(run, "idle")
    before, after = idle["slot_before_writes"], idle["slot"]
    assert idle["peeked"] == 0
    assert after["confirmed_flush_lsn"] == before["confirmed_flush_lsn"]
    assert after["retained_bytes"] > 10 * MIB


def test_a_heartbeat_moves_the_confirmed_position_and_a_running_xacts_record_frees_the_wal(
    run: Any,
) -> None:
    beat, idle = step(run, "heartbeat"), step(run, "idle")
    (tx,) = beat["transactions"]
    assert tx["messages"] == "BMC" and tx["logical_messages"] == [["heartbeat", "beat"]]
    first = beat["slot_after_first"]
    assert pos(first["confirmed_flush_lsn"]) >= pos(idle["slot"]["current_lsn"])
    assert first["restart_lsn"] == idle["slot"]["restart_lsn"]  # confirmed, and still held
    assert first["retained_bytes"] > 10 * MIB
    assert beat["slot"]["retained_bytes"] < MIB and beat["beats_after_record"] >= 1


def test_a_transaction_left_open_holds_the_wal_with_a_healthy_consumer(run: Any) -> None:
    opened = step(run, "open")
    assert opened["sessions"] == [{"state": "idle in transaction", "has_xid": True}]
    before, kept = opened["slot_before_writes"], opened["slot_while_open"]
    assert before["retained_bytes"] < MIB
    assert pos(kept["confirmed_flush_lsn"]) > pos(before["confirmed_flush_lsn"])  # confirmed
    assert kept["retained_bytes"] > 10 * MIB  # and still held: restart_lsn waits for the open one
    assert opened["slot"]["retained_bytes"] < MIB  # released once it committed


def test_an_unread_slot_past_the_cap_is_lost_at_the_checkpoint(run: Any) -> None:
    stall = step(run, "stall")
    start, middle, over, done = stall["readings"]
    assert start["wal_status"] == "reserved" and start["safe_wal_size"] > 60 * MIB
    assert middle["retained_bytes"] > start["retained_bytes"]
    assert middle["safe_wal_size"] < start["safe_wal_size"]
    assert over["retained_bytes"] > 64 * MIB
    assert over["wal_status"] in ("unreserved", "lost")
    assert (done["wal_status"], done["invalidation_reason"]) == ("lost", "wal_removed")
    assert done["restart_lsn"] is None and done["safe_wal_size"] is None
    for r in stall["readings"][:3]:
        assert r["retained_bytes"] == pos(r["current_lsn"]) - pos(r["restart_lsn"])


def test_the_lost_slot_refuses_to_decode(run: Any) -> None:
    peek = step(run, "lost")["peek"]
    assert peek["sqlstate"] == "55000"  # object_not_in_prerequisite_state
    assert peek["message"] == 'can no longer access replication slot "orders_slot"'
    assert "wal_removed" in peek["detail"]
    fresh = step(run, "resnapshot")
    assert [r["order_id"] for r in fresh["snapshot_rows"]] == [A, C, E]
    point = fresh["created"]["consistent_point"]
    assert pos(point) > pos(step(run, "stall")["readings"][-1]["current_lsn"])


def test_a_table_without_a_key_in_the_publication_refuses_updates(run: Any) -> None:
    refused = step(run, "no_key")["update"]
    assert refused["sqlstate"] == "55000"  # object_not_in_prerequisite_state
    assert "does not have a replica identity" in refused["message"]


# The merge: DuckDB over the recorded transactions.

SINK = {
    1: {A: "placed", B: "placed", C: "placed"},
    2: {A: "refunded", B: "deleted", C: "paid", D: "paid", E: "paid"},
    3: {A: "refunded", B: "deleted", C: "shipped", D: "shipped", E: "paid"},
    4: {A: "refunded", B: "deleted", C: "shipped", D: "shipped", E: "paid"},
    5: {A: "refunded", B: "deleted", C: "shipped", D: "deleted", E: "shipped"},
    6: {
        A: "refunded",
        B: "deleted",
        C: "deleted",  # renamed to 4827: closed, not left live
        D: "deleted",
        E: "shipped",
        F: "paid",
        G: "delivered",
    },
    7: dict.fromkeys([A, B, C, D, E, F, G], "deleted") | {H: "placed"},
    8: dict.fromkeys([A, B, C, D, E, F, G], "deleted") | {H: "placed"},
}
# (records, latest rows, inserted, applied, skipped, truncated)
COUNTS = {
    1: (3, 3, 3, 0, 0, 0),
    2: (8, 5, 2, 3, 0, 0),
    3: (2, 2, 0, 2, 0, 0),
    4: (2, 2, 0, 0, 2, 0),
    5: (3, 3, 0, 3, 0, 0),
    # 7 rows: 6 changes and the delete of the old key. Kept: 4826 inserted, 4827 inserted,
    # 4823 applied (its delete); 4826's own rows end in its last update.
    6: (7, 3, 2, 1, 0, 0),
    7: (2, 1, 1, 0, 0, 4),  # 4821, 4825, 4826 and 4827 were live
    8: (8, 5, 0, 0, 5, 0),  # batch 2 again: every key already newer
}


def sink(batch: Any) -> dict[str, str]:
    return {r["order_id"]: "deleted" if r["deleted"] else r["status"] for r in batch["orders"]}


def rows(batch: Any) -> dict[str, Any]:
    return {r["order_id"]: r for r in batch["orders"]}


def test_each_batch_leaves_the_sink_as_worked_by_hand(run: Any) -> None:
    assert [b["batch"] for b in run["merge"]["batches"]] == list(SINK)
    for batch in run["merge"]["batches"]:
        n = batch["batch"]
        assert sink(batch) == SINK[n], n
        counts = (batch["records"], batch["latest"], batch["inserted"], batch["applied"])
        assert (*counts, batch["skipped"], batch["truncated"]) == COUNTS[n], n


def test_an_unchanged_toast_column_never_blanks_the_invoice(run: Any) -> None:
    for batch in run["merge"]["batches"]:
        row = next(r for r in batch["orders"] if r["order_id"] == C)
        assert row["invoice"].startswith(f"{INVOICE} chars"), batch["batch"]
    two, three = run["merge"]["batches"][1:3]
    assert two["filled"] == ["ord_4823: invoice from the target"]
    assert three["filled"] == ["ord_4823: invoice from the old tuple"]  # REPLICA IDENTITY FULL


def test_a_u_takes_the_value_sent_earlier_in_the_same_batch(run: Any) -> None:
    six = run["merge"]["batches"][5]
    assert six["filled"] == [f"{x}: invoice from this batch" for x in (F, C, G)]
    source = {r["order_id"]: r for r in step(run, "cases")["source"]}
    target = rows(six)
    # Insert, invoice, then a status update: the invoice survives the 'u' of the last change.
    assert target[F]["invoice"] == f"{INVOICE} chars, sha256 {source[F]['invoice_sha']}"
    # A stored row given a new invoice, then a status update: the new invoice, not the stored one.
    old = rows(run["merge"]["batches"][4])[C]["invoice"]
    assert target[G]["invoice"] == f"{INVOICE} chars, sha256 {source[G]['invoice_sha']}" != old
    for key in source:  # every live row equals the source, after the batch
        assert target[key]["status"] == source[key]["status"]
        assert target[key]["deleted"] is False


def test_a_key_change_closes_the_old_key(run: Any) -> None:
    *_, renamed = step(run, "cases")["transactions"]
    (change,) = renamed["changes"]
    assert change["old_kind"] == "K" and change["old"]["values"]["order_id"] == C
    assert change["new"]["values"]["order_id"] == G and change["new"]["unchanged"] == ["invoice"]
    target = rows(run["merge"]["batches"][5])
    assert target[C]["deleted"] is True and target[C]["commit_lsn"] == renamed["commit_lsn"]
    assert target[G]["deleted"] is False
    assert C not in {r["order_id"] for r in step(run, "cases")["source"]}


def test_a_message_from_another_application_is_passed_over(run: Any) -> None:
    cases = step(run, "cases")
    assert cases["outside"] == [
        {"lsn": cases["message_lsn"], "prefix": "audit", "content": "nightly export started"}
    ]
    assert all(t["logical_messages"] == [] for t in cases["transactions"])
    assert cases["advanced_to"] == cases["transactions"][-1]["end_lsn"]
    assert pos(cases["advanced_to"]) > pos(cases["message_lsn"])  # confirmed past it


def test_a_truncate_flags_every_row_before_it_and_keeps_the_insert_after(run: Any) -> None:
    (tx,) = step(run, "truncate")["transactions"]
    seven = rows(run["merge"]["batches"][6])
    assert seven[H]["deleted"] is False and seven[H]["commit_lsn"] == tx["commit_lsn"]
    for key in (A, E, F, G):
        assert seven[key]["deleted"] is True and seven[key]["commit_lsn"] == tx["commit_lsn"]
    assert [r["order_id"] for r in step(run, "truncate")["source"]] == [H]


def test_a_new_column_arrives_in_a_relation_message_and_the_target_gains_it(run: Any) -> None:
    one, two = run["merge"]["batches"][:2]
    assert "channel" not in one["orders"][0]
    assert one["added_columns"] == [] and two["added_columns"] == ["channel"]
    assert rows(two)[E]["channel"] == "app"
    # ADD COLUMN ... DEFAULT sent nothing for the rows it gave 'web': 4821 holds null until a copy.
    four, five = run["merge"]["batches"][3:5]
    assert rows(four)[A]["channel"] is None
    copied = {r["order_id"]: r for r in step(run, "resnapshot")["snapshot_rows"]}
    assert copied[A]["channel"] == "web" and copied[E]["channel"] == "app"
    assert rows(five)[A]["channel"] == "web"


def test_after_a_new_snapshot_every_live_row_equals_the_copy_column_by_column(run: Any) -> None:
    copied = step(run, "resnapshot")["snapshot_rows"]
    assert set(copied[0]) == {*COLUMNS, "channel"}  # every column, channel too
    live = {k: r for k, r in rows(run["merge"]["batches"][4]).items() if not r["deleted"]}
    assert sorted(live) == [r["order_id"] for r in copied]
    for r in copied:
        assert {k: live[r["order_id"]][k] for k in r} == r, r["order_id"]


def test_the_redelivered_transactions_are_skipped_by_commit_lsn(run: Any) -> None:
    three, four = run["merge"]["batches"][2:4]
    assert four["orders"] == three["orders"]
    # The stream's rows in the raw change table: 2 of them are the resend.
    assert run["merge"]["append_only"] == {"rows": 21, "distinct_changes": 19}


def test_a_rerun_of_an_old_batch_changes_nothing_but_would_roll_back_without_the_guard(
    run: Any,
) -> None:
    seven, eight = run["merge"]["batches"][6:8]
    assert eight["replay"] is True and eight["orders"] == seven["orders"]
    naive = {r["order_id"]: r for r in run["merge"]["naive_after_replay"]}
    # By hand from batch 2's last change per key: all four back alive after the TRUNCATE.
    assert (naive[A]["status"], naive[A]["deleted"]) == ("refunded", False)
    assert (naive[C]["status"], naive[C]["invoice"], naive[C]["deleted"]) == ("paid", None, False)
    assert (naive[D]["status"], naive[D]["deleted"]) == ("paid", False)
    assert (naive[E]["status"], naive[E]["deleted"]) == ("paid", False)


def test_reconcile_marks_the_order_deleted_while_nothing_read_the_slot(run: Any) -> None:
    five = run["merge"]["batches"][4]
    before = {r["order_id"]: r for r in five["before_reconcile"]}
    assert (before[D]["status"], before[D]["deleted"]) == ("shipped", False)
    after = {r["order_id"]: r for r in five["orders"]}
    assert after[D]["deleted"] is True
    point = step(run, "resnapshot")["created"]["consistent_point"]
    assert after[D]["commit_lsn"] == capture_b9.lsn_text(pos(point) - 1)


def test_the_cards_file_is_what_the_merge_runs(run: Any) -> None:
    names = ["schema", "add_column", "latest", "merge", "truncate", "reconcile"]
    assert list(run["merge"]["sql"]) == names
    assert run["merge"]["sql"] == capture_b9.steps(capture_b9.SQL / "cards.sql")


def test_the_merge_rewrites_the_committed_section_byte_for_byte() -> None:
    committed = json.loads(CAPTURE.read_text(encoding="utf-8"))
    fresh = capture_b9.merge(committed)
    assert json.dumps(fresh, indent=1) == json.dumps(committed["merge"], indent=1)


# The consumer's fill on hand-made changes: the paths the run does not take.


def image(values: dict[str, str | None], unchanged: list[str] | None = None) -> Any:
    return {"values": values, "unchanged": unchanged or []}


def change(kind: str, lsn: int, new: Any, old: Any = None, old_kind: str | None = None) -> Any:
    return {"commit_lsn": lsn, "kind": kind, "relation": capture_b9.TABLE, "new": new,
            "old": old, "old_kind": old_kind}  # fmt: skip


def test_a_key_change_under_default_takes_the_u_value_from_the_old_keys_stored_row() -> None:
    sink = capture_b9.Sink()
    stored = {"order_id": "a", "status": "paid", "invoice": "big"}
    sink.apply(1, capture_b9.snapshot_rows(1, "0/10", [stored]))
    renamed = change(
        "update",
        0x20,
        image({"order_id": "z", "status": "paid", "invoice": None}, ["invoice"]),
        image({"order_id": "a", "status": None, "invoice": None}),
        "K",
    )
    out = sink.fill(2, [renamed])
    assert [(r["op"], r["order_id"], r.get("invoice")) for r in out] == [
        ("delete", "a", None),
        ("update", "z", "big"),
    ]
    assert out[1]["u_filled"] == "invoice from the target"
    state = {r["order_id"]: r for r in sink.apply(2, out)["orders"]}
    assert (state["a"]["deleted"], state["z"]["deleted"], state["z"]["invoice"]) == (
        True,
        False,
        "big",
    )


def test_a_commit_that_starts_at_the_consistent_point_is_merged_not_skipped() -> None:
    # Decoding starts at the consistent point, so a commit record starting exactly there is in
    # the stream and not in the copy. Copied rows stored AT the point would skip it.
    placed = {"order_id": "a", "status": "placed", "invoice": "x"}
    paid = change("update", 0x100, image({"order_id": "a", "status": "paid", "invoice": "x"}))
    gone = {"commit_lsn": "0/100", "changes": [
        {"relation": capture_b9.TABLE, "kind": "truncate", "new": None, "old": None}]}  # fmt: skip

    def status(copied: list[Any], then: list[Any], stream: bool = False) -> tuple[int, Any]:
        sink = capture_b9.Sink()
        sink.apply(1, copied)
        result = sink.stream(2, then) if stream else sink.apply(2, sink.fill(2, then))
        (row,) = result["orders"]
        return result["skipped"], "deleted" if row["deleted"] else row["status"]

    at_point = [{"batch": 1, "commit_lsn": 0x100, "seq": 1, "op": "snapshot", "u_filled": None}
                | placed]  # fmt: skip
    assert status(at_point, [paid]) == (1, "placed")  # the old rule: the update is lost
    assert status(at_point, [gone], stream=True) == (0, "placed")  # and so is the TRUNCATE
    copied = capture_b9.snapshot_rows(1, "0/100", [placed])
    assert copied[0]["commit_lsn"] == 0xFF
    assert status(copied, [paid]) == (0, "paid")
    assert status(copied, [gone], stream=True) == (0, "deleted")


def test_a_u_for_a_row_nothing_holds_stops_the_batch() -> None:
    sink = capture_b9.Sink()
    lone = change("update", 0x20, image({"order_id": "q", "invoice": None}, ["invoice"]))
    with pytest.raises(ValueError, match="came as 'u' and nothing holds it"):
        sink.fill(1, [lone])


def test_a_change_to_a_table_the_consumer_does_not_merge_stops_it() -> None:
    other = {"commit_lsn": "0/30", "changes": [{"relation": "public.order_notes"}]}
    with pytest.raises(ValueError, match="does not merge"):
        capture_b9.sink_changes([other])
