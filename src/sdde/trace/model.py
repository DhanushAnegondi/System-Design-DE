"""Python side of the trace contract.

schema/trace.schema.json owns the shape. The TypedDicts mirror it (a test compares the keys), and
a parsed trace stays the plain JSON dict, so the builder writes it with json.dumps unchanged.
"""

import json
from pathlib import Path
from typing import Any, Literal, NotRequired, TypedDict, cast

from jsonschema import Draft202012Validator

# shortcut: repo-relative, so it needs the editable install; package the file if a wheel is shipped
SCHEMA_PATH = Path(__file__).parents[3] / "schema" / "trace.schema.json"

CardId = str
FileKind = Literal["catalog", "metadata", "manifest-list", "manifest", "data", "extract", "audit"]
FileOp = Literal["write", "unreference", "delete"]
RowOp = Literal["insert", "update", "delete"]
Row = dict[str, str | int | float | None]


class TraceError(Exception):
    """A value that is not a valid sdde.trace/1 trace."""


class Engine(TypedDict):
    name: str
    version: str


class Captured(TypedDict):
    at: str
    script: str
    command: str
    inputs: list[str]
    sha256: dict[str, str]


class Phase(TypedDict):
    id: str
    label: str


class Sql(TypedDict):
    path: str


class FileChange(TypedDict):
    op: FileOp
    path: str
    kind: FileKind
    bytes: int
    records: NotRequired[int]
    snapshot: NotRequired[str]
    view: NotRequired[str]


# functional form because "from" is a Python keyword
PointerMove = TypedDict("PointerMove", {"name": str, "from": str | None, "to": str | None})


class RowChange(TypedDict):
    table: str
    op: RowOp
    key: str
    before: NotRequired[Row]
    after: NotRequired[Row]


Check = TypedDict(
    "Check", {"name": str, "expected": str | float, "actual": str | float, "pass": bool}
)


class Diff(TypedDict):
    files: list[FileChange]
    pointers: list[PointerMove]
    rows: list[RowChange]


class Step(TypedDict):
    id: str
    index: int
    phase: str
    title: str
    caption: str
    cards: list[CardId]
    sql: NotRequired[Sql]
    view: NotRequired[str]
    live: NotRequired[list[str]]
    diff: Diff
    checks: NotRequired[list[Check]]


class State(TypedDict):
    files: dict[str, FileChange]
    pointers: dict[str, str | None]
    rows: dict[str, list[Row]]


class Trace(TypedDict):
    schema: Literal["sdde.trace/1"]
    id: str
    case: Literal["orders"]
    title: str
    engine: list[Engine]
    captured: Captured
    phases: list[Phase]
    initial: State
    steps: list[Step]
    final: State


def parse_trace(data: object) -> Trace:
    """Return data typed as a Trace, or raise TraceError naming each bad JSON path.

    Does not check fold(initial, steps) == final or that card ids resolve; the builder does.
    """
    validator = Draft202012Validator(json.loads(SCHEMA_PATH.read_text("utf-8")))
    found: Any = validator.iter_errors(cast(Any, data))  # pyright: ignore[reportUnknownMemberType]
    problems = [f"{error.json_path}: {error.message}" for error in found]
    if not problems:
        problems = _cross_field_problems(cast(Trace, data))
    if problems:
        raise TraceError("\n".join(problems))
    return cast(Trace, data)


def _cross_field_problems(trace: Trace) -> list[str]:
    phases = {phase["id"] for phase in trace["phases"]}
    seen: set[str] = set()
    problems: list[str] = []
    for position, step in enumerate(trace["steps"]):
        at = f"$.steps[{position}]"
        if step["index"] != position:
            problems.append(f"{at}.index: {step['index']} is not the array position {position}")
        if step["phase"] not in phases:
            problems.append(f"{at}.phase: {step['phase']!r} is not a phases[].id")
        if step["id"] in seen:
            problems.append(f"{at}.id: {step['id']!r} is used by an earlier step")
        seen.add(step["id"])
    return problems
