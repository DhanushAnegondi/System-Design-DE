"""G12 revenue table quality gate: the SQL the sheet prints, run on an in-process DuckDB.

The seed is ours (content/claims/g12.md). The SQL is in sql/revenue-table-quality-gate/. Each entry
of `CASES` builds a fresh database, runs the printed blocks as printed, and returns plain values.
"""

import re
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

import duckdb

SQL = Path(__file__).resolve().parents[2] / "sql" / "revenue-table-quality-gate"
DAY = date(2026, 11, 28)
CHECKS = (
    "missing_lines",
    "extra_lines",
    "repeated_lines",
    "changed_lines",
    "sign_rule",
    "control_totals",
)
Line = tuple[str, str, str, int | None]  # line_id, kind, currency, amount in pence
Result = dict[str, Any]

# 300 charges of 420 pence and 5 refunds of minus 420: 305 lines, 123,900 pence
LINES: list[Line] = [
    *((f"l{n:03d}", "charge", "GBP", 420) for n in range(1, 301)),
    *((f"l{n:03d}", "refund", "GBP", -420) for n in range(301, 306)),
]
REV2: list[Line] = [*LINES, ("l306", "refund", "GBP", -420)]  # 306 lines, 123,480
REV3: list[Line] = [*REV2, ("l307", "refund", "GBP", -420)]  # 307 lines, 123,060


def new() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute((SQL / "schema.sql").read_text("utf-8"))
    return con


def close(
    con: duckdb.DuckDBPyConnection,
    revision: int,
    manifest: list[Line],
    ledger: list[Line] | None = None,
) -> None:
    """Billing closes a revision: the manifest and, from its own query on the ledger, the totals."""
    totals: dict[str, list[int]] = {"GBP": [0, 0]}  # a day with no money still gets a row
    for _, _, currency, amount in manifest if ledger is None else ledger:
        count_and_sum = totals.setdefault(currency, [0, 0])
        count_and_sum[0] += 1
        count_and_sum[1] += amount or 0
    many(
        con,
        "INSERT INTO manifest_lines VALUES (?, ?, ?, ?, ?)",
        [(DAY, revision, i, cur, amt) for i, _, cur, amt in manifest],
    )
    many(
        con,
        "INSERT INTO control_totals VALUES (?, ?, ?, ?, ?)",
        [(DAY, revision, currency, n, total) for currency, (n, total) in totals.items()],
    )


def many(con: duckdb.DuckDBPyConnection, sql: str, rows: list[tuple[Any, ...]]) -> None:
    """One INSERT with all rows: executemany costs a statement per row (1 ms each)."""
    if rows:  # an empty day has no lines
        marks = "(" + ", ".join("?" * len(rows[0])) + ")"
        con.execute(
            f"{sql.rsplit(' VALUES', 1)[0]} VALUES {', '.join([marks] * len(rows))}",
            [value for row in rows for value in row],
        )


def seeded() -> duckdb.DuckDBPyConnection:
    con = new()
    close(con, 1, LINES)
    return con


def stage(
    con: duckdb.DuckDBPyConnection, attempt: str, lines: list[Line], revision: int = 1
) -> None:
    many(
        con,
        "INSERT INTO staged_lines VALUES (?, ?, ?, ?, ?, ?, ?)",
        [(attempt, DAY, revision, i, kind, cur, amt) for i, kind, cur, amt in lines],
    )


def run(con: duckdb.DuckDBPyConnection, name: str, **params: Any) -> list[tuple[Any, ...]]:
    """sql/revenue-table-quality-gate/<name>.sql, a statement at a time as the file has it."""
    rows: list[tuple[Any, ...]] = []
    for statement in con.extract_statements((SQL / f"{name}.sql").read_text("utf-8")):
        used = {key: params[key] for key in re.findall(r"\$(\w+)", statement.query)}
        cursor = con.execute(statement, used)
        rows = cursor.fetchall() if cursor.description else []
    return rows


def gate(con: duckdb.DuckDBPyConnection, attempt: str, revision: int = 1) -> dict[str, int]:
    run(con, "gate", attempt=attempt, day=DAY, revision=revision)
    return results(con, attempt)


def results(con: duckdb.DuckDBPyConnection, attempt: str) -> dict[str, int]:
    rows = con.execute(
        "SELECT check_name, failing FROM gate_results WHERE attempt_id = ?", [attempt]
    ).fetchall()
    found = dict(rows)  # row order is not fixed: report in the sheet's order
    return {name: found[name] for name in CHECKS if name in found}


def publish(
    con: duckdb.DuckDBPyConnection,
    attempt: str,
    publish_id: str,
    revision: int = 1,
    commit: bool = True,
) -> None:
    """The printed transaction. commit=False stops before COMMIT: the job dies, nothing is kept."""
    params = {"attempt": attempt, "publish_id": publish_id, "day": DAY, "revision": revision}
    if commit:
        run(con, "publish", **params)
        return
    *body, _commit = con.extract_statements((SQL / "publish.sql").read_text("utf-8"))
    for statement in body:
        con.execute(statement, {k: params[k] for k in re.findall(r"\$(\w+)", statement.query)})
    con.execute("ROLLBACK")


def deadline(con: duckdb.DuckDBPyConnection) -> list[str]:
    return [str(row[0]) for row in run(con, "deadline", day=DAY)]


def difference(con: duckdb.DuckDBPyConnection, attempt: str) -> list[list[Any]]:
    return [list(row) for row in run(con, "difference", day=DAY, attempt=attempt)]


def approve(con: duckdb.DuckDBPyConnection, attempt: str, replaces: int) -> None:
    con.execute(
        "INSERT INTO approvals VALUES (?, ?, 'finance lead', 'difference read per currency')",
        [attempt, replaces],
    )


def state(con: duckdb.DuckDBPyConnection) -> Result:
    publication = con.execute(
        "SELECT revision, attempt_id, publish_id FROM publications WHERE day = ?", [DAY]
    ).fetchone()
    revenue = con.execute(
        "SELECT currency, line_count, total_minor FROM revenue_daily WHERE day = ? ORDER BY 1",
        [DAY],
    ).fetchall()
    outbox = con.execute(
        "SELECT publish_id, revision, sent_at FROM outbox ORDER BY revision, publish_id"
    ).fetchall()
    return {
        "publication": list(publication) if publication else None,
        "revenue": [list(row) for row in revenue],
        "outbox": [list(row) for row in outbox],
    }


def attempt(
    lines: list[Line],
    manifest: list[Line] = LINES,
    ledger: list[Line] | None = None,
    drop_control: bool = False,
) -> Result:
    """One build, one gate, one publish call, on a day closed as revision 1."""
    con = new()
    close(con, 1, manifest, ledger if ledger is not None else LINES)
    if drop_control:
        con.execute("DELETE FROM control_totals")
    stage(con, "a1", lines)
    verdict = gate(con, "a1")
    publish(con, "a1", "p1")
    return {"gate": verdict, "state": state(con), "deadline": deadline(con)}


def with_line(lines: list[Line], line_id: str, **change: Any) -> list[Line]:
    out: list[Line] = []
    for line in lines:
        if line[0] == line_id:
            _, kind, currency, amount = line
            line = (line_id, kind, change.get("currency", currency), change.get("amount", amount))
        out.append(line)
    return out


def no_results() -> Result:
    con = seeded()
    stage(con, "a1", LINES)
    publish(con, "a1", "p1")
    return {"gate": results(con, "a1"), "state": state(con), "deadline": deadline(con)}


def five_results() -> Result:
    con = seeded()
    stage(con, "a1", LINES)
    gate(con, "a1")
    con.execute("DELETE FROM gate_results WHERE check_name = 'sign_rule'")
    publish(con, "a1", "p1")
    return {"gate": results(con, "a1"), "state": state(con), "deadline": deadline(con)}


def gate_rerun() -> Result:
    con = seeded()
    stage(con, "a1", LINES)
    first = gate(con, "a1")
    con.execute("DELETE FROM staged_lines")  # a rerun would now count every line missing
    after = gate(con, "a1")
    rows = con.execute("SELECT count(*) FROM gate_results WHERE attempt_id = 'a1'").fetchone()
    assert rows is not None
    publish(con, "a1", "p1")
    return {"first": first, "after_rerun": after, "rows": rows[0], "state": state(con)}


def staging_changed_after_gate() -> Result:
    con = seeded()
    stage(con, "a1", LINES)
    verdict = gate(con, "a1")
    con.execute("UPDATE staged_lines SET amount_minor = 999 WHERE line_id = 'l001'")
    publish(con, "a1", "p1")
    return {"gate": verdict, "state": state(con)}


def rerun_after_commit() -> Result:
    con = seeded()
    stage(con, "a1", LINES)
    gate(con, "a1")
    publish(con, "a1", "p1")
    first = state(con)
    con.execute("DELETE FROM staged_lines")
    publish(con, "a1", "p2")  # a new publish id, staging cleaned up
    return {"first": first, "after_rerun": state(con)}


def rollback_before_commit() -> Result:
    con = seeded()
    stage(con, "a1", LINES)
    gate(con, "a1")
    publish(con, "a1", "p1", commit=False)
    after_rollback = state(con)
    publish(con, "a1", "p2")
    return {"after_rollback": after_rollback, "after_retry": state(con)}


def older_revision() -> Result:
    con = new()
    close(con, 1, LINES)
    close(con, 2, REV2)
    stage(con, "a2", REV2, 2)
    gate(con, "a2", 2)
    publish(con, "a2", "p2", 2)  # a day first published at revision 2
    after_2 = state(con)
    stage(con, "a1", LINES)
    gate(con, "a1")
    publish(con, "a1", "p1")
    return {"after_revision_2": after_2, "after_revision_1": state(con)}


def published_revision_1() -> duckdb.DuckDBPyConnection:
    con = seeded()
    stage(con, "a1", LINES)
    gate(con, "a1")
    publish(con, "a1", "p1")
    return con


def same_revision_fixed_attempt() -> Result:
    con = published_revision_1()
    stage(con, "b1", LINES)
    verdict = gate(con, "b1")
    publish(con, "b1", "p2")
    return {"gate": verdict, "state": state(con)}


def restatement(approval: str | None) -> Result:
    """Revision 1 is published; billing closes revision 2; attempt a2 builds and passes."""
    con = published_revision_1()
    close(con, 2, REV2)
    stage(con, "a2", REV2, 2)
    verdict = gate(con, "a2", 2)
    shown = difference(con, "a2")
    if approval:
        approve(con, approval, 1)
    publish(con, "a2", "p2", 2)
    return {"gate": verdict, "difference": shown, "state": state(con)}


def stale_approval() -> Result:
    con = published_revision_1()
    close(con, 2, REV2)
    close(con, 3, REV3)
    for name, lines, revision in (("a2", REV2, 2), ("a3", REV3, 3)):
        stage(con, name, lines, revision)
        gate(con, name, revision)
        approve(con, name, 1)  # both approved as replacing revision 1
    publish(con, "a2", "p2", 2)
    after_a2 = state(con)
    publish(con, "a3", "p3", 3)
    after_a3 = state(con)
    approve(con, "a3", 2)  # the approver reads the new difference and approves again
    publish(con, "a3", "p4", 3)
    return {"after_a2": after_a2, "after_a3": after_a3, "after_new_approval": state(con)}


def difference_first_day() -> list[list[Any]]:
    con = seeded()
    stage(con, "a1", LINES)
    return difference(con, "a1")


def ten_times() -> Result:
    """20 lines of 420,000,000 pence stand for 20,000,000 lines of 420: 8,400,000,000 pence."""
    big: list[Line] = [(f"b{n:02d}", "charge", "GBP", 420_000_000) for n in range(1, 21)]
    con = new()
    close(con, 1, big)
    stage(con, "a1", big)
    verdict = gate(con, "a1")
    publish(con, "a1", "p1")
    types = con.execute(
        "SELECT column_name, data_type FROM information_schema.columns "
        "WHERE column_name IN ('amount_minor', 'total_minor') AND table_name IN "
        "('staged_lines', 'revenue_daily') ORDER BY 1"
    ).fetchall()
    try:
        con.execute("SELECT CAST(8400000000 AS INTEGER)")
        rejects = False
    except duckdb.ConversionException:
        rejects = True
    return {
        "gate": verdict,
        "state": state(con),
        "types": dict(types),
        "integer_rejects_total": rejects,
    }


def regions() -> Result:
    """Billing closes a manifest and control total per region; the same gate runs for each."""
    north = [line for line in LINES if int(line[0][1:]) <= 150 or 301 <= int(line[0][1:]) <= 303]
    south = [line for line in LINES if line not in north]
    out: Result = {}
    for name, lines in (("north", north), ("south", south)):
        con = new()
        close(con, 1, lines)
        stage(con, "a1", lines)
        out[name] = {"gate": gate(con, "a1")}
        publish(con, "a1", "p1")
        out[name]["state"] = state(con)
    out["world"] = {
        "lines": sum(out[r]["state"]["revenue"][0][1] for r in ("north", "south")),
        "total_minor": sum(out[r]["state"]["revenue"][0][2] for r in ("north", "south")),
    }
    con = seeded()  # one control total for the whole day
    stage(con, "a1", north)
    out["half_against_day_total"] = gate(con, "a1")
    return out


CASES: dict[str, Callable[[], Any]] = {
    "attempt_1_drops_refunds": lambda: attempt(LINES[:300]),
    "attempt_2_correct": lambda: attempt(LINES),
    "cancelling_errors": lambda: attempt(
        with_line(with_line(LINES, "l001", amount=840), "l002", amount=0)
    ),
    "short_manifest": lambda: attempt(
        [line for line in LINES if line[0] != "l300"],
        manifest=[line for line in LINES if line[0] != "l300"],
        ledger=LINES,
    ),
    "repeated_line": lambda: attempt([*LINES, LINES[0]]),
    "extra_line": lambda: attempt([*LINES, ("l999", "charge", "GBP", 420)]),
    "wrong_currency": lambda: attempt(with_line(LINES, "l001", currency="EUR")),
    "no_control_total": lambda: attempt(LINES, drop_control=True),
    "no_control_total_empty_staging": lambda: attempt([], drop_control=True),
    "null_amount": lambda: attempt(with_line(LINES, "l001", amount=None)),
    "no_results": no_results,
    "five_results": five_results,
    "zero_day": lambda: attempt([], manifest=[], ledger=[]),
    "gate_rerun": gate_rerun,
    "staging_changed_after_gate": staging_changed_after_gate,
    "rerun_after_commit": rerun_after_commit,
    "rollback_before_commit": rollback_before_commit,
    "older_revision": older_revision,
    "same_revision_fixed_attempt": same_revision_fixed_attempt,
    "restatement_without_approval": lambda: restatement(None),
    "restatement_approved": lambda: restatement("a2"),
    "approval_for_another_attempt": lambda: restatement("zz"),
    "stale_approval": stale_approval,
    "difference_first_day": difference_first_day,
    "ten_times": ten_times,
    "regions": regions,
}
