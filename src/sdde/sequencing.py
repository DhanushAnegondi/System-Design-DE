"""P17 job sequencing, a simulation of content/claims/p17.md. No orchestrator or engine runs."""

from collections import Counter
from dataclasses import replace
from typing import Any

from sdde.fence import Prepared, Record, Table

MINUTES = {"pull": 20, "load": 10, "facts": 30, "totals": 5, "report": 1}
KEY = "facts/2026-11-26"
ReportKey = tuple[str, str, int]  # report, ride day, report version
REPORT: ReportKey = ("finance", "2026-11-26", 1)


class Mail:
    def __init__(self, checks_key: bool) -> None:
        self.checks_key = checks_key
        self.delivered: list[ReportKey] = []

    def send(self, key: ReportKey) -> None:
        if not (self.checks_key and key in self.delivered):
            self.delivered.append(key)


def report_step(mail: Mail, log: set[ReportKey], key: ReportKey, crash: bool = False) -> None:
    """Send unless the log has the key; a crash falls between the send and the record."""
    if key in log:
        return
    mail.send(key)
    if not crash:
        log.add(key)


def failures() -> list[dict[str, Any]]:
    """The step fails at its end once (report: after the send), then the work is run again."""
    steps = list(MINUTES)
    out: list[dict[str, Any]] = []
    for fail_at in steps[1:]:
        done = steps[: steps.index(fail_at) + 1]
        sent = fail_at == "report"
        script = Mail(checks_key=False)  # one script, no sent log
        for _ in range(sent + 1):
            script.send(REPORT)
        tasks, log = Mail(checks_key=True), set[ReportKey]()
        if sent:
            report_step(tasks, log, REPORT, crash=True)
        report_step(tasks, log, REPORT)
        out.append(
            {
                "fail_at": fail_at,
                "one_task": {
                    "repeated_minutes": sum(MINUTES[s] for s in done),
                    "sent_log": False,
                    "emails": len(script.delivered),
                },
                "five_tasks": {
                    "repeated_minutes": MINUTES[fail_at],
                    "sent_log": True,
                    "emails": len(tasks.delivered),
                },
            }
        )
    return out


def facts(version: int, *rides: tuple[str, str]) -> Record:
    return Record({"input": version}, {"input": [list(r) for r in rides]})


V1 = facts(1, ("r1", "A"), ("r2", "A"), ("r3", "B"))
V2 = facts(2, ("r1", "A"), ("r2", "A"), ("r3", "B"), ("r4", "B"))
V2_OTHER = facts(2, ("r1", "A"), ("r2", "A"), ("r3", "B"), ("r4", "A"))
V3 = facts(3, ("r1", "A"), ("r2", "A"), ("r3", "B"), ("r4", "B"), ("r5", "A"))


def stored(table: Table) -> dict[str, Any]:
    row = table.rows[KEY]
    rides = row.content["input"]
    return {
        "version": row.versions["input"],
        "facts": len(rides),
        "totals": dict(sorted(Counter(station for _, station in rides).items())),
    }


def cases(drop: str = "") -> list[dict[str, Any]]:
    table = Table(drop)
    out: list[dict[str, Any]] = []

    def note(name: str, result: str) -> None:
        out.append({"case": name, "result": result} | stored(table))

    note("run_v1", table.put(KEY, V1))
    note("same_v1_again", table.put(KEY, V1))
    note("crash_before_commit_v2", table.put(KEY, V2, crash=True))
    note("rerun_v2", table.put(KEY, V2))
    first = table.claim(KEY)  # this attempt finds the rows there, as after a crash past the commit
    note("retry_after_commit_v2", table.put(KEY, V2, attempt=first))
    note("older_version_new_attempt", table.put(KEY, V1))
    note("v2_other_content", table.put(KEY, V2_OTHER))
    note("older_attempt_same_v2", table.put(KEY, V2, attempt=first))
    return out


def race(drop: str = "") -> dict[str, Any]:
    """A reads, B claims, reads and commits, then A commits."""
    table = Table(drop)
    table.put(KEY, V1)
    a = table.claim(KEY)
    a_read = table.prepare(KEY, a, V2)
    b_result = table.put(KEY, V3)
    a_commit = table.commit(a_read)
    a_reread = table.put(KEY, V2, attempt=a) if a_commit == "lost" else a_commit
    return {
        "a_read": a_read.verdict,
        "b": b_result,
        "a_commit": a_commit,
        "a_reread": a_reread,
    } | stored(table)


class Step(Table):
    """A step's table with a result version for each key, raised only when its rows change."""

    def __init__(self, drop: str = "") -> None:
        super().__init__(drop)
        self.result: dict[str, int] = {}

    def commit(self, p: Prepared) -> str:
        before = self.rows.get(p.key)
        verdict = super().commit(p)
        if verdict == "applied" and (before is None or before.content != p.record.content):
            self.result[p.key] = self.result.get(p.key, 0) + 1
        return verdict


def fix_rerun(drop: str = "") -> dict[str, list[dict[str, Any]]]:
    """Fixed code, same input: held until a person raises the day's fix number."""
    table, totals = Step(drop), Step(drop)
    totals_key = "totals/2026-11-26"
    mail, log = Mail(checks_key=True), set[ReportKey]()
    cases: list[dict[str, Any]] = []
    downstream: list[dict[str, Any]] = []

    def note(name: str, result: str) -> None:
        row = table.rows[KEY]
        cases.append(
            {"case": name, "result": result, "input": row.versions["input"], "fix": row.fix}
            | {"totals": stored(table)["totals"]}
        )

    def follow(after: str) -> None:
        """Totals reads the facts result version; the report is keyed by the totals version."""
        counts = Record({"input": table.result[KEY]}, {"input": stored(table)["totals"]})
        answer = totals.put(totals_key, counts)
        version = totals.result[totals_key]
        report_step(mail, log, (*REPORT[:2], version))
        downstream.append(
            {"after": after, "facts_version": table.result[KEY], "totals_answer": answer}
            | {"report_version": version, "emails": len(mail.delivered)}
        )

    old = table.claim(KEY)
    table.put(KEY, V2_OTHER, attempt=old)  # what the old code wrote from input version 2
    follow("old_code_run")
    fixed = replace(V2, fix=1)
    note("fixed_code_same_fix_number", table.put(KEY, V2))
    note("stopped_before_commit", table.put(KEY, fixed, crash=True))
    note("older_input_new_attempt", table.put(KEY, replace(V1, fix=1)))
    note("fixed_rerun", table.put(KEY, fixed))
    follow("fixed_rerun")
    note("late_old_attempt", table.put(KEY, V2_OTHER, attempt=old))
    note("newer_input_old_fix_number", table.put(KEY, V3))
    note("same_rows_fix_number_2", table.put(KEY, replace(V2, fix=2)))
    follow("same_rows_fix_number_2")
    return {"cases": cases, "downstream": downstream}


def mail_cases() -> list[dict[str, Any]]:
    def emails(checks_key: bool, crash: bool, versions: tuple[int, ...] = (1, 1)) -> int:
        mail, log = Mail(checks_key), set[ReportKey]()
        for n, version in enumerate(versions):
            report_step(mail, log, (*REPORT[:2], version), crash=crash and n == 0)
        return len(mail.delivered)

    return [
        {"case": "retry_after_record", "emails": emails(True, False)},
        {"case": "crash_before_record_service_checks_key", "emails": emails(True, True)},
        {"case": "crash_before_record_no_key_check", "emails": emails(False, True)},
        {"case": "changed_report_new_version", "emails": emails(True, False, (1, 2))},
    ]


def estimate() -> dict[str, int]:
    """Start 01:00, due 07:00, every step grows with the data; retries=2 and 300 s delay."""
    total = sum(MINUTES.values())
    after_facts = MINUTES["facts"] + MINUTES["totals"] + MINUTES["report"]
    return {
        "total_minutes": total,
        "slack_at_1x": 360 - total,
        "run_at_5x": 5 * total,
        "slack_at_5x": 360 - 5 * total,
        "repeat_facts_on_at_5x": 5 * after_facts,
        "run_at_10x": 10 * total,
        "final_failure_minutes": 3 * MINUTES["facts"] + 2 * 5,
    }
