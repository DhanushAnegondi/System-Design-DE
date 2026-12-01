"""P10 transactional writes on PostgreSQL 16 and Kafka 4.4.

`uv run python scripts/capture_patterns.py p10` (add `--mutate` to commit the read position
outside the Kafka transaction and write results/batch10/mutant-p10.json). Needs Docker: Kafka
first, then PostgreSQL, never both. Writes data/patterns/p10/captured/capture.json. Steps s1 to
s7 and k1 to k5 follow content/claims/p10.md.
"""

# confluent-kafka's stubs are partial.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from typing import Any, LiteralString, cast

import psycopg
from confluent_kafka import KafkaException, TopicPartition

from sdde import kafkabox
from sdde import pgcapture as pg
from sdde import txwrites as tx

OUT = pg.ROOT / "data" / "patterns" / "p10" / "captured" / "capture.json"
TOPICS = ("log", "receipts", "totals", "open", "ride-ends", "fares", "fenced")


# --- Kafka ----------------------------------------------------------------------------------------


def k1() -> dict[str, Any]:
    a, plain = tx.producer("p10-log-a"), kafkabox.producer()
    for records, finish in ((("a1", "a2"), a.commit_transaction), (("b1", "b2"), None)):
        a.begin_transaction()
        tx.send(a, "p10-log", *records)
        (finish or a.abort_transaction)(30)
        tx.settle("p10-log")
    tx.send(plain, "p10-log", "p1")
    return {level: tx.read("p10-log", level) for level in tx.LEVELS}


def k2() -> dict[str, Any]:
    p = tx.producer("p10-fare")
    for ride, finish in (("r1", p.commit_transaction), ("r2", p.abort_transaction)):
        p.begin_transaction()
        tx.send(p, "p10-receipts", ride)
        tx.send(p, "p10-totals", ride)
        finish(30)
        for topic in ("p10-receipts", "p10-totals"):
            tx.settle(topic)
    return {
        level: {name: tx.values(f"p10-{name}", level) for name in ("receipts", "totals")}
        for level in tx.LEVELS
    }


def k3() -> dict[str, Any]:
    a = tx.producer("p10-open-a")
    a.begin_transaction()
    tx.send(a, "p10-open", "x1")
    tx.send(kafkabox.producer(), "p10-open", "x2")
    while_open = {level: tx.values("p10-open", level) for level in tx.LEVELS}
    a.commit_transaction(30)
    tx.settle("p10-open")
    after = {"read_committed": tx.values("p10-open", "read_committed")}
    return {"while_open": while_open, "after_commit": after}


def k4(mutate: bool) -> dict[str, Any]:
    """Read a ride end, write its fare and the read position in one transaction."""
    tx.send(kafkabox.producer(), "p10-ride-ends", "r1", "r2")
    p = tx.producer("p10-pricer")
    c = tx.consumer("p10-pricer", "read_committed")
    out: dict[str, Any] = {}

    def process(ride: str, abort: bool) -> None:
        position = c.position(c.assignment())
        if mutate:  # the mistake: the position is saved before and outside the transaction
            c.commit(offsets=position, asynchronous=False)
        p.begin_transaction()
        tx.send(p, "p10-fares", ride)
        if not mutate:
            p.send_offsets_to_transaction(position, c.consumer_group_metadata(), 30)
        (p.abort_transaction if abort else p.commit_transaction)(30)
        tx.settle("p10-fares")

    try:
        c.subscribe(["p10-ride-ends"])
        first = tx.next_record(c)
        assert first
        process(first[0], abort=False)
        out["first"] = {"input": list(first), "committed": tx.committed(c)}
        second = tx.next_record(c)
        assert second
        process(second[0], abort=True)
        out["aborted"] = {
            "input": list(second),
            "committed": tx.committed(c),
            "position": c.position(c.assignment())[0].offset,
        }
        c.seek(TopicPartition("p10-ride-ends", 0, tx.committed(c)))
        again = tx.next_record(c)
        out["after_seek"] = {"input": again and list(again)}
        if again:
            process(again[0], abort=False)
        out["retried"] = {"committed": tx.committed(c)}
    finally:
        c.close()
    out["outputs"] = {level: tx.values("p10-fares", level) for level in tx.LEVELS}
    restarted = tx.consumer("p10-pricer", "read_committed")
    try:
        restarted.subscribe(["p10-ride-ends"])
        given = tx.next_record(restarted)
        out["restarted_consumer"] = [list(given)] if given else []
    finally:
        restarted.close()
    return out


def k5() -> dict[str, Any]:
    a = tx.producer("p10-a")
    a.begin_transaction()
    tx.send(a, "p10-fenced", "f1")
    tx.producer("p10-a")  # a second copy with the same id
    try:
        a.commit_transaction(30)
    except KafkaException as exc:
        error = exc.args[0].name()
    else:
        raise RuntimeError("the older producer was allowed to commit")
    tx.settle("p10-fenced")
    return {"error": error} | {level: tx.values("p10-fenced", level) for level in tx.LEVELS}


def kafka(mutate: bool) -> dict[str, Any]:
    with kafkabox.broker():
        for name in TOPICS:
            kafkabox.new_topic(f"p10-{name}", 1)
        return kafkabox.versions() | {
            "producer_config": kafkabox.PRODUCER,
            "k1": k1(),
            "k2": k2(),
            "k3": k3(),
            "k4": k4(mutate),
            "k5": k5(),
        }


# --- PostgreSQL -----------------------------------------------------------------------------------


def row_by_row(conn: pg.Conn) -> dict[str, Any]:
    bad = tx.CHARGES[:2] + [tx.CHARGES[2] | {"amount_cents": -150}]
    s1: dict[str, Any] = {}
    for charge in bad:
        try:
            tx.rows(conn, "insert_charge", **charge)
        except psycopg.errors.CheckViolation as exc:
            s1["sqlstate"] = exc.sqlstate
    s1["charges"] = tx.counts(conn)["charges"]
    tx.rows(conn, "empty")

    with pg.session() as job:
        job.execute("BEGIN")
        # Run record and total go in first, so all three tables hold something to lose.
        tx.rows(job, "record_run", night=tx.NIGHT, input_hash="practice")
        tx.rows(job, "insert_total", night=tx.NIGHT, total_cents=700, charges=3)
        for charge in bad[:2]:
            tx.rows(job, "insert_charge", **charge)
        s2: dict[str, Any] = {"seen_before_error": tx.counts(conn)}
        try:
            tx.rows(job, "insert_charge", **bad[2])
        except psycopg.errors.CheckViolation as exc:
            s2["sqlstate"] = exc.sqlstate
        try:
            tx.counts(job)
        except psycopg.errors.InFailedSqlTransaction as exc:
            s2["next_statement"] = exc.sqlstate
        job.execute("ROLLBACK")
    s2["after_rollback"] = tx.counts(conn)
    return {"s1": s1, "s2": s2}


def closed_early(conn: pg.Conn) -> dict[str, Any]:
    job = pg.session()
    job.execute("BEGIN")
    assert tx.bill_keyed(job, tx.CHARGES) == "billed"
    pid = job.info.backend_pid
    job.close()
    deadline = time.monotonic() + 20
    while tx.rows(conn, "waiting", pid=pid):  # still listed: the server has not ended it
        if time.monotonic() > deadline:
            raise RuntimeError("the closed session is still running")
        time.sleep(0.05)
    return {"after_close": tx.counts(conn)}


def once(conn: pg.Conn) -> dict[str, Any]:
    for _ in range(2):
        with conn.transaction():
            tx.write(conn, tx.CHARGES)
    s4 = {"charges": tx.counts(conn)["charges"]}
    tx.rows(conn, "empty")

    changed = tx.CHARGES[:2] + [tx.CHARGES[2] | {"amount_cents": 175}]
    s5: dict[str, Any] = {
        "first": tx.bill(conn, tx.CHARGES),
        "again": tx.bill(conn, tx.CHARGES),
        "changed": tx.bill(conn, changed),
    }
    s5["charges"] = tx.counts(conn)["charges"]
    s5["total"] = tx.rows(conn, "report_total", night=tx.NIGHT)
    tx.rows(conn, "empty")

    with pg.session() as a, pg.session() as b, ThreadPoolExecutor(max_workers=1) as pool:
        with a.transaction():
            first = tx.bill_keyed(a, tx.CHARGES)
            second = pool.submit(tx.bill, b, tx.CHARGES)
            pid = b.info.backend_pid
            waiting = pg.wait_until(
                lambda: [r for r in tx.rows(conn, "waiting", pid=pid) if r[0] == "Lock"], second
            )
        s6: dict[str, Any] = {"waiting": waiting[0], "first": first}
        s6["second"] = second.result(timeout=30)
    s6["charges"] = tx.counts(conn)["charges"]
    return {"s4": s4, "s5": s5, "s6": s6}


def two_reads(conn: pg.Conn) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for name, begin in (
        ("read_committed", "BEGIN"),
        ("repeatable_read", "BEGIN ISOLATION LEVEL REPEATABLE READ"),
    ):
        tx.rows(conn, "empty")
        with pg.session() as report:
            report.execute(cast("LiteralString", begin))
            charges = tx.rows(report, "report_charges", night=tx.NIGHT)
            tx.bill(conn, tx.CHARGES)
            total = tx.rows(report, "report_total", night=tx.NIGHT)
            report.execute("COMMIT")
        out[name] = {"charges": charges, "total": total}
    return out


def capture(conn: pg.Conn, kafka_run: dict[str, Any]) -> dict[str, Any]:
    pg.script(conn, tx.SQL / "001_schema.sql")
    out = row_by_row(conn)
    out["s3"] = closed_early(conn)
    out |= once(conn)
    out["s7"] = two_reads(conn)
    sql = {p.name: p.read_text(encoding="utf-8") for p in sorted(tx.SQL.glob("*.sql"))}
    return {"sql": sql} | out | {"kafka": kafka_run, "estimate": tx.estimate()}


def main(mutate: bool = False) -> int:
    out = pg.ROOT / "results" / "batch10" / "mutant-p10.json" if mutate else OUT
    try:
        kafka_run = kafka(mutate)
    except (OSError, RuntimeError, subprocess.CalledProcessError, KafkaException) as exc:
        print(f"error: Kafka capture failed: {exc}", file=sys.stderr)
        return 1
    return pg.server(partial(capture, kafka_run=kafka_run), out)
