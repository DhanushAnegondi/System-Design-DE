"""M3 loaders: identity, facts and month-end MRR. One batch = one transaction, one loader.

`fail` marks where the capture cuts the loader: "before_commit" closes the session after the
batch's writes and before commit; "after_commit" loses the reply once the commit is done.
"""

import hashlib
import json
import re
from datetime import date, datetime, timedelta
from typing import Any, LiteralString, cast

import psycopg

from sdde import pgcapture as pg

SQL = pg.ROOT / "sql" / "modeling" / "saas"
IDENTITY = pg.steps(SQL / "003_identity_load.sql")
DIM = pg.steps(SQL / "004_dim_account.sql")
FACTS = pg.steps(SQL / "005_facts.sql")
FIRST, LAST = datetime(1, 1, 1), datetime(9999, 12, 31)
WINDOW = (datetime(2026, 7, 1), datetime(2026, 10, 1))
KINDS = {"plan_change": "fct_plan_change", "seat_change": "fct_seat_change",
         "invoice": "fct_invoice"}  # fmt: skip

Input = dict[str, Any]


def do(conn: pg.Conn, statement: str, params: Any = None) -> list[Any]:
    cur = conn.execute(cast("LiteralString", statement), params)
    return list(cur.fetchall()) if cur.description else []


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, default=str).encode()).hexdigest()


def create(conn: pg.Conn) -> None:
    for statement in (IDENTITY["create"], DIM["create"], FACTS["create"]):
        do(conn, statement)


def _batch(
    conn: pg.Conn, batch_id: str, inputs: list[Input], one: Any, fail: str | None
) -> dict[str, Any]:
    payload = digest(inputs)
    with conn.transaction():
        if not do(conn, IDENTITY["new_batch"], (batch_id, payload, len(inputs))):
            if do(conn, IDENTITY["batch_hash"], (batch_id,))[0][0] != payload:
                return {"status": "batch_rejected", "outcomes": []}
            return {
                "status": "stored",
                "outcomes": pg.query(conn, IDENTITY["outcomes"], (batch_id,)),
            }
        for number, item in enumerate(inputs, 1):
            table, source_id, outcome = one(conn, item)
            row = (batch_id, number, table, source_id, outcome, json.dumps(item, default=str))
            do(conn, IDENTITY["outcome"], row)
        outcomes = pg.query(conn, IDENTITY["outcomes"], (batch_id,))
        if fail == "before_commit":
            conn.close()
            raise pg.Crash
    if fail == "after_commit":
        raise pg.Crash
    return {"status": "loaded", "outcomes": outcomes}


def identity_load(
    conn: pg.Conn, batch_id: str, inputs: list[Input], fail: str | None = None
) -> dict[str, Any]:
    keys = [(i["system"], i["key"]) for i in inputs]
    if len(set(keys)) != len(keys):
        return {"status": "batch_rejected", "outcomes": []}
    ordered = sorted(inputs, key=lambda i: i["system"] != "app")  # app rows first
    return _batch(conn, batch_id, ordered, identity_one, fail)


def identity_one(conn: pg.Conn, item: Input) -> tuple[str, str, str]:
    system, key, revision = item["system"], item["key"], item["revision"]
    delete = bool(item.get("deleted"))
    row_hash = digest({k: v for k, v in item.items() if k != "revision"})

    def done(outcome: str) -> tuple[str, str, str]:
        return system, key, outcome

    def held(reason: str) -> tuple[str, str, str]:
        text = json.dumps(item, default=str)
        do(conn, IDENTITY["hold"], (system, key, revision, row_hash, text, reason))
        return done(reason)

    # The map is read first: a delete never creates an identity.
    found = do(conn, IDENTITY["mapped"], (system, key))
    partner = do(conn, IDENTITY["partner"], {"system": system, "key": key})
    if not found:
        if delete:
            return held("unknown_key")
        account = partner[0][0] if partner else do(conn, IDENTITY["new_account"])[0][0]
        do(conn, IDENTITY["map"], (system, key, account, revision, row_hash))
        if do(conn, IDENTITY["mapped"], (system, key))[0][0] != account:
            return held("conflict")
        reason = _apply_dim(conn, account, item)
        if reason:
            return held(reason)
    else:
        account, stored, stored_hash, deleted_at = found[0]
        if partner and partner[0][0] != account:
            return held("conflict")  # an approval that would join two account IDs
        if revision < stored:
            return held("stale")
        if revision == stored:
            return done("duplicate") if row_hash == stored_hash else held("conflict")
        if deleted_at is not None:
            return held("after_delete")
        if not delete:
            reason = _apply_dim(conn, account, item)
            if reason:
                return held(reason)
        gone = item["effective_at"] if delete else None
        do(conn, IDENTITY["advance"], (revision, row_hash, gone, system, key))
    do(conn, IDENTITY["review"], {"system": system, "key": key})
    return done("applied")


def _apply_dim(conn: pg.Conn, account: int, item: Input) -> str | None:
    """Add or fill a version; returns a reason when the change cannot be applied."""
    if item["system"] == "billing" and do(
        conn,
        "SELECT 1 FROM saas.approved_match WHERE customer_no = %s",
        (item["key"],),
    ):
        return None  # the app profile describes this account
    attrs = (item.get("name"), item.get("domain"), item.get("country"))
    at = datetime.fromisoformat(item["effective_at"])
    current = do(conn, DIM["current"], (account,))
    if not current:
        do(conn, DIM["insert"], (account, at, LAST, *attrs, False))
        return None
    key, valid_from, inferred, *old = current[0]
    if tuple(old) == attrs:
        return None
    closed = do(conn, DIM["closed_until"])[0][0]
    if closed is not None and at < closed:
        return "late_change"  # it would change a published month
    times = [r[0] for r in do(conn, DIM["fact_times"], (account,))]
    if inferred and old == [None, None, None]:
        if all(t >= at for t in times):
            do(conn, DIM["fill"], (*attrs, at, key))
            do(conn, DIM["insert"], (account, valid_from, at, None, None, None, True))
            return None
        if not all(t < at for t in times):
            return "late_change"
    elif at <= valid_from or any(t >= at for t in times):
        return "late_change"
    do(conn, DIM["close"], (at, key))
    do(conn, DIM["insert"], (account, at, LAST, *attrs, False))
    return None


def fact_load(
    conn: pg.Conn, batch_id: str, inputs: list[Input], fail: str | None = None
) -> dict[str, Any]:
    return _batch(conn, batch_id, inputs, _fact_one, fail)


def _fact_one(conn: pg.Conn, item: Input) -> tuple[str, str, str]:
    kind, source_id = item["kind"], item["id"]
    table = KINDS[kind]
    return table, source_id, _fact_outcome(conn, item, table)


def _fact_outcome(conn: pg.Conn, item: Input, table: str) -> str:
    kind, key = item["kind"], item["key"]
    source_hash = digest(item)
    id_column = "invoice_no" if kind == "invoice" else "change_id"
    old = do(conn, f"SELECT source_hash FROM saas.{table} WHERE {id_column} = %s", (item["id"],))
    if old:
        return "duplicate" if old[0][0] == source_hash else "conflict"
    at = datetime.fromisoformat(item["event_at"])
    if kind != "invoice":  # seat and plan changes feed month-end MRR
        if not WINDOW[0] <= at < WINDOW[1]:
            return "out_of_window"
        closed = do(conn, DIM["closed_until"])[0][0]
        if closed is not None and at < closed:
            return "closed_month"
    system = "billing" if kind == "invoice" else "app"
    # Identity writes for a fact that is then refused roll back with this savepoint.
    refused = ""
    with conn.transaction():
        refused, account_key = _resolve(conn, system, key, at)
        if refused:
            raise psycopg.Rollback
        _insert_fact(conn, item, at, account_key, source_hash)
    return refused or "accepted"


def _resolve(conn: pg.Conn, system: str, key: str | None, at: datetime) -> tuple[str, int]:
    """(refusal reason or "", account row key at the event time)."""
    if key is None or not re.fullmatch(r"\d{4}", key):
        return "", 0
    found = do(conn, IDENTITY["mapped"], (system, key))
    if found:
        account, deleted_at = found[0][0], found[0][3]
        if deleted_at is not None and at >= deleted_at:
            return "inactive_link", 0
    else:
        partner = do(conn, IDENTITY["partner"], {"system": system, "key": key})
        if partner:
            account, deleted_at = partner[0]
            if deleted_at is not None:  # a deleted link resolves no new one
                return "inactive_link", 0
        else:
            account = do(conn, IDENTITY["new_account"])[0][0]
            do(conn, DIM["insert"], (account, FIRST, LAST, None, None, None, True))
        do(conn, IDENTITY["map"], (system, key, account, 0, ""))
    rows = do(conn, DIM["covering"], (account, at, at))
    if len(rows) != 1:
        return ("no_version" if not rows else "overlap"), 0
    return "", rows[0][0]


def _insert_fact(
    conn: pg.Conn, item: Input, at: datetime, account_key: int, source_hash: str
) -> None:
    date_key = int(at.strftime("%Y%m%d"))
    plan = "(SELECT plan_key FROM saas.dim_plan WHERE plan_code = %s)"
    tail = (at, item["key"], source_hash)
    if item["kind"] == "plan_change":
        do(
            conn,
            f"INSERT INTO saas.fct_plan_change VALUES (%s,%s,%s,{plan},{plan},%s,%s,%s)",
            (item["id"], date_key, account_key, item["previous"], item["new"], *tail),
        )
    elif item["kind"] == "seat_change":
        do(
            conn,
            "INSERT INTO saas.fct_seat_change VALUES (%s,%s,%s,%s,%s,%s,%s)",
            (item["id"], date_key, account_key, item["delta"], *tail),
        )
    else:
        next_month = (at.date().replace(day=1) + timedelta(days=32)).replace(day=1)
        month_end = int((next_month - timedelta(days=1)).strftime("%Y%m%d"))
        do(
            conn,
            f"INSERT INTO saas.fct_invoice VALUES (%s,%s,%s,%s,{plan},%s,%s,%s,%s)",
            (item["id"], date_key, month_end, account_key, item["plan"], item["amount"], *tail),
        )


def mrr_build(conn: pg.Conn, month_end: date, extra_seats: int = 0) -> str:
    """Publish one month end in one transaction; a published month is only compared.

    `extra_seats` perturbs the computed rows so the capture can show a differing rebuild failing.
    """
    month_end_key = int(month_end.strftime("%Y%m%d"))
    params = {"next": datetime.combine(month_end, datetime.min.time()) + timedelta(days=1),
              "month_end_key": month_end_key}  # fmt: skip
    with conn.transaction():
        rows = [tuple(r) for r in do(conn, FACTS["mrr"], params)]
        rows = [(*r[:4], r[4] + extra_seats, r[5]) for r in rows]
        if any(r[4] < 0 or r[2] is None for r in rows):
            return "failed"
        stored = do(
            conn,
            "SELECT * FROM saas.fct_mrr_month WHERE month_end_key = %s ORDER BY 1",
            (month_end_key,),
        )
        if stored:
            return "unchanged" if [tuple(r) for r in stored] == rows else "failed"
        for row in rows:
            do(conn, "INSERT INTO saas.fct_mrr_month VALUES (%s,%s,%s,%s,%s,%s)", row)
    return "built"
