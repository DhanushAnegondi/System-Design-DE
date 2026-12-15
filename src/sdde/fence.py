"""The publish rule shared by P17, P18 and P19: attempt fence, input versions, compare-and-swap.

A simulation of our own design. `commit` is the one atomic step (in a database: a row lock or a
conditional update). Writers are stepped in a fixed order, so this shows the rule, not that a
database implementation is race free.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

# One guard each can be left out, for the mutation checks.
GUARDS = ("fence", "subset", "incomparable", "version", "content", "compare")


@dataclass(frozen=True)
class Record:
    versions: dict[str, int]  # input name -> input version
    content: dict[str, Any]  # input name -> what was published for it
    fix: int = 0  # P17: raised by a person after a code fix; never lower than the published one


@dataclass(frozen=True)
class Prepared:
    key: str
    record: Record
    verdict: str
    seen: dict[str, int]  # revisions that must still hold at commit


class Table:
    def __init__(self, drop: str = "") -> None:
        self.drop = drop
        self.rows: dict[str, Record] = {}
        self.revision: dict[str, int] = {}
        self.attempts: dict[str, int] = {}

    def _bump(self, key: str) -> None:
        self.revision[key] = self.revision.get(key, 0) + 1

    def claim(self, key: str) -> int:
        """A new attempt number, committed before the attempt reads any input."""
        self.attempts[key] = self.attempts.get(key, 0) + 1
        self._bump(key)
        return self.attempts[key]

    def judge(self, key: str, attempt: int, new: Record) -> str:
        if self.drop != "fence" and attempt < self.attempts.get(key, 0):
            return "stale"
        old = self.rows.get(key)
        if old is None:
            return "applied"
        missing = old.versions.keys() - new.versions.keys()
        extra = new.versions.keys() - old.versions.keys()
        if self.drop != "incomparable" and missing and extra:
            return "conflict"
        if self.drop != "subset" and missing and not extra:
            return "stale"
        shared = old.versions.keys() & new.versions.keys()
        if self.drop != "version" and any(new.versions[n] < old.versions[n] for n in shared):
            return "stale"
        # Only a higher fix number lets the same input version publish other content.
        raised = 0 if self.drop == "fix" else new.fix - old.fix
        if raised < 0:
            return "stale"
        if (
            self.drop != "content"
            and raised == 0
            and any(
                new.versions[n] == old.versions[n] and new.content[n] != old.content[n]
                for n in shared
            )
        ):
            return "conflict"
        return "duplicate" if new == old else "applied"

    def prepare(
        self, key: str, attempt: int, record: Record, also: dict[str, int] | None = None
    ) -> Prepared:
        """Read and judge. `also` holds revisions of other rows the record was built from."""
        seen = {key: self.revision.get(key, 0)} | (also or {})
        return Prepared(key, record, self.judge(key, attempt, record), seen)

    def commit(self, p: Prepared) -> str:
        if p.verdict not in ("applied", "duplicate"):
            return p.verdict
        # A duplicate is only true while the inputs it was read from still hold.
        if self.drop != "compare" and any(self.revision.get(k, 0) != r for k, r in p.seen.items()):
            return "lost"
        if p.verdict == "applied":
            self.rows[p.key] = p.record
            self._bump(p.key)
        return p.verdict

    def write(
        self,
        key: str,
        attempt: int,
        build: Callable[[], tuple[Record, dict[str, int]]],
        crash: bool = False,
    ) -> str:
        """Build, judge, commit; a writer that loses the compare builds again from fresh reads."""
        while True:
            record, also = build()
            prepared = self.prepare(key, attempt, record, also)
            if crash:
                return "crashed"
            result = self.commit(prepared)
            if result != "lost":
                return result

    def put(
        self,
        key: str,
        record: Record,
        attempt: int | None = None,
        crash: bool = False,
    ) -> str:
        """`write` for a record that needs no other rows; a new attempt unless one is given."""
        number = self.claim(key) if attempt is None else attempt
        return self.write(key, number, lambda: (record, {}), crash)
