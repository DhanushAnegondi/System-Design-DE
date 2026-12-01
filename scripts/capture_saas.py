"""M3: keys and conformed dimensions on a B2B subscription model.

`uv run python scripts/capture_saas.py` writes sql/modeling/saas/002_seed.sql and
data/modeling/saas/captured/capture.json. `--mutate` removes the loader's revision comparison and
writes to results/m1-m3/mutant-saas.json instead. Needs Docker.
"""

import inspect
import sys
from collections.abc import Callable
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sdde import pgcapture as pg
from sdde import saas

ROOT = pg.ROOT
SQL = saas.SQL
OUT = ROOT / "data" / "modeling" / "saas" / "captured" / "capture.json"
MONTHS = [date(2026, 7, 31), date(2026, 8, 31), date(2026, 9, 30)]
REVISION_GUARD = '        if revision < stored:\n            return held("stale")\n'
D = Decimal


def build_rows() -> dict[str, list[dict[str, Any]]]:
    plans = [
        {"plan_key": k, "plan_code": c, "billing_period": b, "seat_price_eur": D(p)}
        for k, c, b, p in [(1, "starter", "monthly", "8.00"), (2, "team", "monthly", "15.00"),
                           (3, "annual", "annual", "100.00")]
    ]  # fmt: skip
    domains = {1002: "acme.example", 1003: "acme.example", 1017: "northwind.example",
               1018: "mail.example", 1019: None}  # fmt: skip
    apps: list[dict[str, Any]] = [
        {
            "account_id": str(i),
            "name": f"Company {i}",
            "domain": domains.get(i, f"c{i}.example"),
            "opening_plan_code": "annual" if i == 1002 else "starter" if i >= 1018 else "team",
            "opening_seats": {1001: 10, 1002: 10, 1003: 0}.get(i, 5),
        }
        for i in range(1001, 1021)
    ]
    billing: list[dict[str, Any]] = [
        {"customer_no": str(7000 + i), "name": f"Company {1000 + i} billing",
         "domain": apps[i - 1]["domain"]}
        for i in range(1, 17)
    ] + [
        {"customer_no": "1001", "name": "Northwind Ltd", "domain": "northwind.example"},
        {"customer_no": "7018", "name": "Quill Labs", "domain": "mail.example"},
    ]  # fmt: skip
    matches = [{"app_id": str(1000 + i), "customer_no": str(7000 + i)} for i in range(1, 17)]

    def profile(batch: str, system: str, key: str, revision: int, at: str, name: str,
                domain: str | None, country: str) -> dict[str, Any]:  # fmt: skip
        return {"batch_id": batch, "source_system": system, "source_key": key,
                "source_revision": revision, "effective_at": datetime.fromisoformat(at),
                "name": name, "domain": domain, "country": country}  # fmt: skip

    first = "2026-06-01 00:00:00"
    profiles = [
        profile("ID-1", "app", a["account_id"], 1, first, a["name"], a["domain"], "DE")
        for a in apps
    ] + [
        profile("ID-1", "billing", b["customer_no"], 1, first, b["name"], b["domain"], "DE")
        for b in billing
        if b["customer_no"] != "7018"
    ]
    for key, at, country in (("1004", "2026-07-15", "AT"), ("1005", "2026-08-10", "NL"),
                             ("1006", "2026-09-05", "FR")):  # fmt: skip
        a = apps[int(key) - 1001]
        profiles.append(profile("ID-2", "app", key, 2, at, a["name"], a["domain"], country))
    profiles.append(
        profile("ID-3", "billing", "7018", 1, "2026-07-10", "Quill Labs", "mail.example", "IE")
    )

    def ts(text: str) -> datetime:
        return datetime.fromisoformat(text)

    changes = [("1006", "2026-08-01 00:00:00")] + [
        (str(i), "2026-07-15 09:00:00") for i in range(1007, 1014)
    ]
    plan_changes = [
        {"change_id": f"PC-{n:03d}", "account_id": a, "changed_at": ts(t),
         "previous_plan_code": "team", "new_plan_code": "starter"}
        for n, (a, t) in enumerate(changes, 1)
    ]  # fmt: skip
    seats = [("1001", "2026-07-31 23:59:59", 2), ("1001", "2026-08-01 00:00:00", 3)] + [
        (str(i), f"2026-07-{d} 10:00:00", 1) for i in range(1004, 1018) for d in (10, 20)
    ]
    seat_changes = [
        {"change_id": f"SC-{n:03d}", "account_id": a, "changed_at": ts(t), "seats_delta": delta}
        for n, (a, t, delta) in enumerate(seats, 1)
    ]

    others = [str(n) for n in range(7006, 7017)]
    bills: list[tuple[str, str | None, str, str, str]] = [
        ("F-1", "7001", "team", "180.00", "2026-07-31"),
        ("F-1", "7002", "annual", "1000.00", "2026-07-05"),  # a whole year billed at once
        ("F-1", "7003", "team", "15.00", "2026-07-05"),
        ("F-1", "7004", "team", "105.00", "2026-07-16"),
        ("F-1", "7004", "team", "15.00", "2026-07-25"),
        ("F-1", "7005", "team", "90.00", "2026-07-18"),
        ("F-1", "7005", "team", "-90.00", "2026-07-28"),  # credit note
        *[("F-1", c, "team", "75.00", "2026-07-22") for c in others],
        ("F-1", "1001", "starter", "40.00", "2026-07-08"),
        ("F-1", None, "starter", "12.00", "2026-07-09"),  # no customer number
        ("F-1", "7018", "starter", "45.00", "2026-07-12"),  # before its profile arrives
        ("F-2", "7018", "starter", "5.00", "2026-07-09"),
        ("F-2", "7018", "starter", "6.00", "2026-07-10"),
        ("F-1", "7001", "team", "225.00", "2026-08-31"),
        *[("F-1", c, "team", "75.00", "2026-08-22") for c in others],
        *[("F-1", c, "team", "75.00", "2026-09-22") for c in others[:5]],
    ]
    invoices = [
        {"invoice_no": f"INV-{n:04d}", "batch_id": b, "customer_no": c, "plan_code": p,
         "amount_eur": D(amount), "issued_at": ts(f"{day} 12:00:00")}
        for n, (b, c, p, amount, day) in enumerate(bills, 1)
    ]  # fmt: skip
    return {
        "dim_plan": plans,
        "app_account": apps,
        "billing_customer": billing,
        "approved_match": matches,
        "src_profile": profiles,
        "src_plan_change": plan_changes,
        "src_seat_change": seat_changes,
        "src_invoice": invoices,
    }


def profile_input(system: str, key: str, revision: int, at: str, name: str | None = None,
                  domain: str | None = None, country: str | None = None) -> saas.Input:  # fmt: skip
    return {"system": system, "key": key, "revision": revision, "effective_at": at,
            "name": name, "domain": domain, "country": country}  # fmt: skip


def invoice(number: str, key: str | None, at: str, amount: str = "10.00") -> saas.Input:
    return {"kind": "invoice", "id": number, "key": key, "event_at": at, "plan": "team",
            "amount": amount}  # fmt: skip


def seat(number: str, key: str, at: str, delta: int = 1) -> saas.Input:
    return {"kind": "seat_change", "id": number, "key": key, "event_at": at, "delta": delta}


def plan_change(number: str, key: str, at: str) -> saas.Input:
    return {"kind": "plan_change", "id": number, "key": key, "event_at": at, "previous": "team",
            "new": "annual"}  # fmt: skip


def source_batches(conn: pg.Conn) -> dict[str, list[saas.Input]]:
    """The batches as the committed seed holds them."""
    out: dict[str, list[saas.Input]] = {}
    for b, system, key, revision, at, name, domain, country in saas.do(
        conn, "SELECT * FROM saas.src_profile ORDER BY batch_id, source_system, source_key"
    ):
        out.setdefault(b, []).append(
            profile_input(system, key, revision, str(at), name, domain, country)
        )
    for i, a, at, old, new in saas.do(conn, "SELECT * FROM saas.src_plan_change ORDER BY 1"):
        out.setdefault("F-1", []).append(plan_change(i, a, str(at)) | {"previous": old, "new": new})
    for i, a, at, delta in saas.do(conn, "SELECT * FROM saas.src_seat_change ORDER BY 1"):
        out["F-1"].append(seat(i, a, str(at), delta))
    for i, b, c, plan, amount, at in saas.do(conn, "SELECT * FROM saas.src_invoice ORDER BY 1"):
        out.setdefault(b, []).append(invoice(i, c, str(at), str(amount)) | {"plan": plan})
    return out


def state(conn: pg.Conn) -> dict[str, Any]:
    tables = ("account_registry", "key_map", "dim_account", "fct_plan_change", "fct_seat_change",
              "fct_invoice", "fct_mrr_month")  # fmt: skip
    return {t: pg.query(conn, f"SELECT * FROM saas.{t} ORDER BY 1, 2") if t != "account_registry"
            else pg.query(conn, f"SELECT * FROM saas.{t} ORDER BY 1") for t in tables}  # fmt: skip


def one(result: dict[str, Any]) -> str:
    return result["outcomes"][0][2] if result["outcomes"] else result["status"]


def scalar(conn: pg.Conn, statement: str, *params: Any) -> Any:
    rows = pg.query(conn, statement, params or None)
    return rows[0][0] if rows else None


def counts(conn: pg.Conn) -> dict[str, int]:
    names = {"load_batch": "load_batch", "registry": "account_registry", "key_map": "key_map"}
    return {k: scalar(conn, f"SELECT count(*) FROM saas.{t}") for k, t in names.items()}


def cut(action: Callable[[pg.Conn], Any]) -> dict[str, int]:
    """Run a loader on its own session, cut it before commit, read from another session."""
    pg.crashes(lambda: action(pg.session()))
    with pg.session() as other:
        return counts(other)


def load(conn: pg.Conn) -> dict[str, Any]:
    """The committed run: ID-1, ID-2, F-1, ID-3, F-2, with the failures along the way."""
    batches = source_batches(conn)
    rollback: dict[str, Any] = {
        "identity_seen_by_other_session": cut(
            lambda c: saas.identity_load(c, "ID-1", batches["ID-1"], fail="before_commit")
        )
    }
    first = saas.identity_load(conn, "ID-1", batches["ID-1"])
    rollback["identity_rerun_outcomes"] = len(first["outcomes"])

    before = state(conn)
    again = saas.identity_load(conn, "ID-1", batches["ID-1"])
    identity: dict[str, Any] = {
        "rerun": {
            "unchanged": state(conn) == before,
            "outcomes_returned": len(again["outcomes"]),
            "outcomes_stored": scalar(
                conn, "SELECT count(*) FROM saas.load_outcome WHERE batch_id = 'ID-1'"
            ),
        }
    }
    same = saas.identity_load(conn, "ID-1b", batches["ID-1"][:1])
    identity["same_input_new_batch"] = {
        "outcomes": [o[2] for o in same["outcomes"]],
        "unchanged": state(conn) == before,
    }

    pg.crashes(lambda: saas.identity_load(conn, "ID-2", batches["ID-2"], fail="after_commit"))
    committed = state(conn)
    retry = saas.identity_load(conn, "ID-2", batches["ID-2"])
    rollback["lost_reply"] = {
        "unchanged": state(conn) == committed,
        "returned_stored": retry["status"] == "stored" and len(retry["outcomes"]) == 3,
        "outcomes_per_input": scalar(
            conn,
            "SELECT max(n) FROM (SELECT count(*) AS n FROM saas.load_outcome "
            "WHERE batch_id = 'ID-2' GROUP BY source_id) AS c",
        ),
    }

    rollback["fact_seen_by_other_session"] = (
        cut(lambda c: saas.fact_load(c, "F-1", batches["F-1"], fail="before_commit")) | {}
    )
    # load_batch holds the identity batches already; the cut fact batch adds none.
    rollback["fact_seen_by_other_session"]["load_batch"] -= 3
    saas.fact_load(conn, "F-1", batches["F-1"])

    early = "SELECT account_key FROM saas.fct_invoice WHERE source_key = '7018' AND date_key = %s"
    key_before = scalar(conn, early, 20260712)
    saas.identity_load(conn, "ID-3", batches["ID-3"])
    saas.fact_load(conn, "F-2", batches["F-2"])
    versions = (
        "SELECT valid_from::text, valid_to::text, inferred, name FROM saas.dim_account "
        "WHERE account_durable_id = (SELECT account_durable_id FROM saas.key_map "
        "WHERE source_system = 'billing' AND source_key = %s) ORDER BY valid_from"
    )
    before_row = pg.query(
        conn,
        "SELECT account_key, inferred, name FROM saas.dim_account WHERE account_key = %s",
        (scalar(conn, early, 20260709),),
    )[0]
    inferred = {
        "same_period": {
            "fact_key_before": key_before,
            "fact_key_after": scalar(conn, early, 20260712),
            "filled_key": scalar(conn, early, 20260710),
            "versions": pg.query(conn, versions, ("7018",)),
        },
        "late_before": dict(zip(("account_key", "inferred", "name"), before_row, strict=True)),
    }
    return {"rollback": rollback, "identity": identity, "inferred": inferred, "versions": versions}


def identity_cases(conn: pg.Conn) -> dict[str, Any]:
    """Each case in its own rolled-back transaction."""
    mapped = (
        "SELECT account_durable_id, source_revision, deleted_at::text FROM saas.key_map "
        "WHERE source_system = %s AND source_key = %s"
    )

    def link(system: str, key: str) -> list[Any]:
        return pg.query(conn, mapped, (system, key))

    def send(batch: str, *items: saas.Input) -> str:
        return one(saas.identity_load(conn, batch, list(items)))

    held = "SELECT count(*) FROM saas.held_input"
    when = "2026-08-15 00:00:00"
    base = profile_input("app", "1007", 1, "2026-06-01 00:00:00", "Company 1007",
                         "c1007.example", "DE")  # fmt: skip
    out: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        conn.execute("INSERT INTO saas.approved_match VALUES ('1017', '1001')")
        kept = link("billing", "1001")
        outcome = send("X-1", profile_input("billing", "1001", 2, when, "Northwind Ltd"))
        out["other_account"] = {
            "outcome": outcome,
            "link_kept": link("billing", "1001") == kept,
            "held": scalar(conn, held),
        }
    with conn.transaction(force_rollback=True):
        before = state(conn)
        out["batch_reused"] = {
            "outcome": send("ID-1", base),
            "unchanged": state(conn) == before,
        }
    with conn.transaction(force_rollback=True):
        # Same account, higher revision, same attributes: applies and advances the revision.
        out["higher_revision"] = {
            "outcome": send("X-2", base | {"revision": 3}),
            "revision": link("app", "1007")[0][1],
        }
        out["stale"] = {"outcome": send("X-3", base | {"revision": 2})}
        out["stale"]["revision_kept"] = link("app", "1007")[0][1] == 3
        out["same_revision"] = {"outcome": send("X-4", base | {"revision": 3, "country": "CH"})}
        out["same_revision"]["revision_kept"] = link("app", "1007")[0][1] == 3
        versions = "SELECT count(*) FROM saas.dim_account"
        n = scalar(conn, versions)
        gone = base | {"revision": 4, "deleted": True, "effective_at": when}
        out["delete"] = {
            "outcome": send("X-5", gone),
            "deleted_at_set": link("app", "1007")[0][2] == when,
            "versions_kept": scalar(conn, versions) == n,
        }
        out["delete_replay"] = send("X-6", gone)
        older = send("X-7", base | {"revision": 3, "country": "CH"})
        out["older_after_delete"] = older
        out["older_upsert"] = {
            "outcome": send("X-8", base | {"revision": 5}),
            "still_deleted": link("app", "1007")[0][2] == when,
        }
    with conn.transaction(force_rollback=True):
        before = state(conn)
        outcome = send("X-9", profile_input("app", "1999", 2, when) | {"deleted": True})
        out["unmapped_delete"] = {"outcome": outcome, "unchanged": state(conn) == before}
    return out


def fact_cases(conn: pg.Conn, versions: str) -> dict[str, Any]:
    """Time lookup, inferred branches, refused new links and source delete, all rolled back."""
    key_of = "SELECT account_key FROM saas.fct_invoice WHERE invoice_no = %s"

    def send(batch: str, item: saas.Input) -> str:
        return one(saas.fact_load(conn, batch, [item]))

    def looked_up(batch: str, at: str) -> dict[str, Any]:
        outcome = send(batch, invoice(batch, "7004", at))
        return {"outcome": outcome, "account_key": scalar(conn, key_of, batch)}

    first_row = (
        "SELECT d.account_key FROM saas.dim_account AS d INNER JOIN saas.key_map AS k "
        "USING (account_durable_id) WHERE k.source_system = 'app' AND k.source_key = '1004' "
        "ORDER BY d.valid_from"
    )
    keys = [r[0] for r in pg.query(conn, first_row)]
    time: dict[str, Any] = {"version_keys": keys}
    with conn.transaction(force_rollback=True):
        time["late_old"] = looked_up("T-1", "2026-07-01 08:00:00")
        time["boundary"] = looked_up("T-2", "2026-07-15 00:00:00")
    for case, until, at in (
        ("gap", "2026-07-10", "2026-07-12 00:00:00"),
        ("overlap", "2026-07-20", "2026-07-16 00:00:00"),
    ):
        with conn.transaction(force_rollback=True):
            conn.execute("UPDATE saas.dim_account SET valid_to = %s WHERE account_key = %s",
                         (until, keys[0]))  # fmt: skip
            time[case] = looked_up(f"T-{case}", at)

    # A new billing key whose approved partner has no covering version, or two: nothing is kept.
    refused: dict[str, Any] = {}
    for case, change in (
        ("no_version",
         "UPDATE saas.dim_account SET valid_to = '2026-07-10' WHERE account_key = %s"),
        ("overlap", "UPDATE saas.dim_account SET valid_to = '2026-07-20' WHERE account_key = %s"),
        ("inactive_link", "UPDATE saas.key_map SET deleted_at = '2026-08-01' WHERE source_key = "
         "'1004' AND source_system = 'app' AND %s > 0"),
    ):  # fmt: skip
        with conn.transaction(force_rollback=True):
            saas.do(conn, change, (keys[0],))
            if case == "no_version":
                conn.execute("UPDATE saas.dim_account SET valid_from = '2026-07-20' "
                             "WHERE account_key = %s", (keys[1],))  # fmt: skip
            conn.execute("DELETE FROM saas.approved_match WHERE app_id = '1004'")
            conn.execute("INSERT INTO saas.approved_match VALUES ('1004', '7099')")
            before = state(conn)
            outcome = send("R-1", invoice("R-1", "7099", "2026-07-16 00:00:00"))
            refused[case] = {"outcome": outcome, "unchanged": state(conn) == before}

    inferred: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        send("L-1", invoice("L-1", "7090", "2026-07-05 12:00:00"))
        saas.identity_load(
            conn, "L-2", [profile_input("billing", "7090", 1, "2026-08-01 00:00:00", "Later Co")]
        )
        inferred["later_profile"] = {
            "versions": pg.query(conn, versions, ("7090",)),
            "fact_on_inferred": scalar(
                conn,
                "SELECT d.inferred FROM saas.fct_invoice AS f INNER JOIN saas.dim_account AS d "
                "USING (account_key) WHERE f.invoice_no = 'L-1'",
            ),
        }
    with conn.transaction(force_rollback=True):
        send("B-1", invoice("B-1", "7091", "2026-07-05 12:00:00"))
        send("B-2", invoice("B-2", "7091", "2026-08-05 12:00:00"))
        result = saas.identity_load(
            conn, "B-3", [profile_input("billing", "7091", 1, "2026-08-01 00:00:00", "Both Co")]
        )
        inferred["both_sides"] = {
            "outcome": one(result),
            "versions": len(pg.query(conn, versions, ("7091",))),
        }

    with conn.transaction(force_rollback=True):
        saas.identity_load(
            conn,
            "D-1",
            [profile_input("billing", "7006", 2, "2026-08-15 00:00:00") | {"deleted": True}],
        )
        after = send("D-2", invoice("D-2", "7006", "2026-08-20 00:00:00"))
        before_it = send("D-3", invoice("D-3", "7006", "2026-08-01 00:00:00"))
        deleted = {
            "after": after,
            "before": before_it,
            "same_account": scalar(conn, key_of, "D-3") == scalar(conn, key_of, "INV-0008"),
        }
    return {"time_lookup": time, "refused_new_link": refused, "inferred": inferred,
            "source_delete": deleted}  # fmt: skip


def mrr(conn: pg.Conn) -> dict[str, Any]:
    first = [saas.mrr_build(conn, m) for m in MONTHS]
    published = state(conn)
    out: dict[str, Any] = {
        "mrr_build": {
            "rebuild": saas.mrr_build(conn, MONTHS[0]),
            "differing": saas.mrr_build(conn, MONTHS[0], extra_seats=1),
            "rows_unchanged": state(conn) == published,
        },
        "mrr_first_build": first,
    }
    late: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        for case, item in (
            ("seat", seat("Z-1", "1004", "2026-07-25 00:00:00")),
            ("plan", plan_change("Z-2", "1004", "2026-07-25 00:00:00")),
            ("before_window", seat("Z-3", "1004", "2026-06-30 23:59:59")),
            ("after_window", seat("Z-4", "1004", "2026-10-01 00:00:00")),
        ):
            late[case] = one(saas.fact_load(conn, case, [item]))
        retro = profile_input("app", "1008", 2, "2026-07-20 00:00:00", "Renamed")
        late["profile"] = one(saas.identity_load(conn, "profile", [retro]))
        late["rebuild"] = [saas.mrr_build(conn, m) for m in MONTHS]
        late["rows_identical"] = state(conn)["fct_mrr_month"] == published["fct_mrr_month"]
    out["closed_inputs"] = late
    # 1 seat at an annual price of 100.02 is 8.335 a month.
    with conn.transaction(force_rollback=True):
        conn.execute("DELETE FROM saas.fct_mrr_month")
        conn.execute("UPDATE saas.dim_plan SET seat_price_eur = 100.02 WHERE plan_code = 'annual'")
        conn.execute("UPDATE saas.app_account SET opening_seats = 1 WHERE account_id = '1002'")
        saas.mrr_build(conn, MONTHS[0])
        out["tie"] = scalar(
            conn,
            "SELECT m.mrr_eur FROM saas.fct_mrr_month AS m INNER JOIN saas.key_map AS k "
            "USING (account_durable_id) WHERE k.source_system = 'app' AND k.source_key = '1002'",
        )
    with conn.transaction(force_rollback=True):
        conn.execute("DELETE FROM saas.fct_mrr_month")
        conn.execute("UPDATE saas.app_account SET opening_seats = 0 WHERE account_id = '1001'")
        conn.execute("UPDATE saas.fct_seat_change SET seats_delta = -9 WHERE change_id = 'SC-001'")
        out["negative_seats"] = saas.mrr_build(conn, MONTHS[0])
    return out


def fact_replay(conn: pg.Conn) -> dict[str, Any]:
    original = source_batches(conn)["F-1"]
    first = next(i for i in original if i["id"] == "INV-0001")
    out: dict[str, Any] = {}
    with conn.transaction(force_rollback=True):
        for case, item in (
            ("same_invoice", first),
            ("other_key", first | {"key": "7099"}),
            ("closed_month", seat("Z-9", "1004", "2026-07-25 00:00:00")),
        ):
            before = state(conn)
            outcome = one(saas.fact_load(conn, case, [item]))
            out[case] = {"outcome": outcome, "unchanged": state(conn) == before}
        out["other_key"]["original_batch_outcome"] = scalar(
            conn,
            "SELECT outcome FROM saas.load_outcome WHERE batch_id = 'F-1' "
            "AND source_id = 'INV-0001'",
        )
    return out


def queries(conn: pg.Conn) -> dict[str, Any]:
    files = {
        p.stem.removeprefix("q_"): pg.steps(p) for p in sorted((SQL / "queries").glob("*.sql"))
    }
    out: dict[str, Any] = {}
    for name in ("source_clash", "unknown_count", "reconcile", "bus_matrix", "mrr",
                 "mrr_sum_wrong", "drill_across"):  # fmt: skip
        out[name] = pg.run(conn, files[name][name])
    out["matching"] = {k: pg.query(conn, v) for k, v in files["matching"].items()}
    out["matching"]["distinct_ids"] = out["matching"]["distinct_ids"][0][0]
    out["drill_across_broken"] = {
        k: pg.query(conn, v) for k, v in files["drill_across_broken"].items()
    }
    out["dim_versions"] = pg.run(conn, files["dim_versions"]["dim_versions"])
    with conn.transaction(force_rollback=True):  # swapped roles must show
        for column, role in (("previous_plan_key", "new_plan"), ("new_plan_key", "previous_plan")):
            saas.do(conn, f"COMMENT ON COLUMN saas.fct_plan_change.{column} IS 'role: {role}'")
        out["bus_matrix_swapped"] = pg.run(conn, files["bus_matrix"]["bus_matrix"])
    return out


def capture(conn: pg.Conn, mutate: bool = False) -> dict[str, Any]:
    if mutate:
        source = inspect.getsource(saas.identity_one)
        assert REVISION_GUARD in source
        namespace = dict(vars(saas))
        exec(source.replace(REVISION_GUARD, ""), namespace)
        saas.identity_one = namespace["identity_one"]
    pg.script(conn, SQL / "001_source.sql")
    conn.execute("SET search_path TO saas")
    pg.script(conn, SQL / "002_seed.sql")
    saas.create(conn)
    out = load(conn)
    versions = out.pop("versions")
    out["identity"]["conflicts"] = identity_cases(conn)
    cases = fact_cases(conn, versions)
    out["inferred"] |= cases.pop("inferred")
    out |= cases | mrr(conn)
    out["fact_replay"] = fact_replay(conn)
    out["queries"] = queries(conn)
    tables = ("app_account", "billing_customer", "approved_match", "dim_plan", "account_registry",
              "key_map", "dim_account", "dim_date", "fct_plan_change", "fct_seat_change",
              "fct_invoice", "fct_mrr_month")  # fmt: skip
    out["row_counts"] = {t: scalar(conn, f"SELECT count(*) FROM saas.{t}") for t in tables}
    return out


def main() -> int:
    (SQL / "002_seed.sql").write_text(
        pg.inserts("saas", build_rows(), "scripts/capture_saas.py"),
        encoding="utf-8",
        newline="\n",
    )
    if "--mutate" in sys.argv:
        return pg.server(
            lambda c: capture(c, True), ROOT / "results" / "m1-m3" / "mutant-saas.json"
        )
    return pg.server(capture, OUT)


if __name__ == "__main__":
    sys.exit(main())
