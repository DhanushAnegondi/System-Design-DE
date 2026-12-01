"""Contract tests for schema/trace.schema.json and sdde.trace.model (01 section 3.3)."""

import json
from pathlib import Path
from typing import Any, get_args, is_typeddict

import pytest
from jsonschema import Draft202012Validator

from sdde.trace import model
from sdde.trace.model import TraceError, parse_trace

ROOT = Path(__file__).parents[2]
FIXTURES = Path(__file__).parent / "fixtures"
SCHEMA: dict[str, Any] = json.loads((ROOT / "schema/trace.schema.json").read_text("utf-8"))

# (type name, required keys, optional keys), copied by hand from 01 section 3.3
TOP = {"schema", "id", "case", "title", "engine", "captured", "phases", "initial", "steps", "final"}
STEP = {"id", "index", "phase", "title", "caption", "cards", "diff"}
SHAPES: list[tuple[str, set[str], set[str]]] = [
    ("Trace", TOP, set()),
    ("Engine", {"name", "version"}, set()),
    ("Captured", {"at", "script", "command", "inputs", "sha256"}, set()),
    ("Phase", {"id", "label"}, set()),
    ("Step", STEP, {"sql", "view", "live", "checks"}),
    ("Sql", {"path"}, set()),
    ("Diff", {"files", "pointers", "rows"}, set()),
    ("FileChange", {"op", "path", "kind", "bytes"}, {"records", "snapshot", "view"}),
    ("PointerMove", {"name", "from", "to"}, set()),
    ("RowChange", {"table", "op", "key"}, {"before", "after"}),
    ("Check", {"name", "expected", "actual", "pass"}, set()),
    ("State", {"files", "pointers", "rows"}, set()),
]


def fixture(name: str) -> Any:
    return json.loads((FIXTURES / name).read_text("utf-8"))


def changed(name: str, keys: tuple[str | int, ...], value: object) -> Any:
    data = fixture(name)
    target = data
    for key in keys[:-1]:
        target = target[key]
    target[keys[-1]] = value
    return data


def schema_error_paths(data: Any) -> list[str]:
    errors: Any = Draft202012Validator(SCHEMA).iter_errors(data)  # pyright: ignore[reportUnknownMemberType]
    return [error.json_path for error in errors]


def test_schema_is_a_valid_draft_2020_12_schema() -> None:
    assert SCHEMA["$schema"] == "https://json-schema.org/draft/2020-12/schema"
    Draft202012Validator.check_schema(SCHEMA)


@pytest.mark.parametrize("name", ["minimal.json", "full.json"])
def test_valid_fixture_parses_unchanged(name: str) -> None:
    assert schema_error_paths(fixture(name)) == []
    assert parse_trace(fixture(name)) == fixture(name)


def test_step_view_is_an_optional_string() -> None:
    data = changed("minimal.json", ("steps", 0, "view"), "data/orders/captured/x/scan.json")
    assert parse_trace(data) == data
    with pytest.raises(TraceError, match=r"\$\.steps\[0\]\.view: "):
        parse_trace(changed("minimal.json", ("steps", 0, "view"), 5))


def test_step_live_is_an_optional_list_of_strings() -> None:
    data = changed("minimal.json", ("steps", 0, "live"), ["warehouse/x.parquet"])
    assert parse_trace(data) == data
    with pytest.raises(TraceError, match=r"\$\.steps\[0\]\.live\[0\]: "):
        parse_trace(changed("minimal.json", ("steps", 0, "live"), [5]))


@pytest.mark.parametrize(
    ("name", "path", "word"),
    [
        ("broken-no-card.json", "$.steps[0].cards", "non-empty"),
        ("broken-no-title.json", "$.steps[0]", "'title'"),
        ("broken-unknown-diff-key.json", "$.steps[0].diff", "'layout'"),
    ],
)
def test_broken_fixture_is_rejected_at_its_path(name: str, path: str, word: str) -> None:
    assert schema_error_paths(fixture(name)) == [path]
    with pytest.raises(TraceError) as error:
        parse_trace(fixture(name))
    assert f"{path}: " in str(error.value)
    assert word in str(error.value)


@pytest.mark.parametrize(
    ("keys", "value"),
    [
        (("schema",), "sdde.trace/2"),
        (("case",), "users"),
        (("steps",), []),
        (("steps", 0, "id"), "Not Kebab"),
        (("steps", 0, "cards"), ["iceberg/files-immutable"]),
        (("steps", 0, "layout"), {}),
        (("steps", 0, "kind"), "write"),
        (("steps", 0, "sql"), {"path": "D:/x.sql"}),
        (("steps", 0, "diff", "files"), [{"op": "move", "path": "a", "kind": "data", "bytes": 1}]),
        (("steps", 0, "diff", "files"), [{"op": "write", "path": "a", "kind": "log", "bytes": 1}]),
        (("steps", 0, "diff", "rows"), [{"table": "t", "op": "upsert", "key": "1"}]),
        (("final", "rows"), {"t": [{"flag": True}]}),
        (("final", "pointers"), {"p": 1}),
        (("layout",), {}),
        (
            ("steps", 0, "diff", "files"),
            [{"op": "write", "path": "a", "kind": "data", "bytes": 1, "snapshot": 1}],
        ),
        (
            ("steps", 0, "diff", "files"),
            [{"op": "write", "path": "a", "kind": "data", "bytes": -1}],
        ),
        (("steps", 0, "checks"), [{"name": "n", "expected": True, "actual": 1, "pass": True}]),
    ],
)
def test_value_outside_the_contract_is_rejected(keys: tuple[str | int, ...], value: object) -> None:
    data = changed("minimal.json", keys, value)
    assert schema_error_paths(data) != []
    with pytest.raises(TraceError):
        parse_trace(data)


@pytest.mark.parametrize(
    ("key", "value"), [("index", 2), ("index", 0), ("phase", "backfill"), ("id", "load-0001")]
)
def test_rule_the_schema_cannot_express_is_rejected(key: str, value: object) -> None:
    data = changed("full.json", ("steps", 1, key), value)
    assert schema_error_paths(data) == []
    with pytest.raises(TraceError, match=rf"\$\.steps\[1\]\.{key}: "):
        parse_trace(data)


@pytest.mark.parametrize("data", [None, [], "trace"])
def test_input_that_is_not_an_object_is_rejected(data: object) -> None:
    with pytest.raises(TraceError, match=r"\$: "):
        parse_trace(data)


@pytest.mark.parametrize(("name", "required", "optional"), SHAPES)
def test_schema_and_python_model_have_the_documented_keys(
    name: str, required: set[str], optional: set[str]
) -> None:
    node = SCHEMA if name == "Trace" else SCHEMA["$defs"][name]
    assert set(node["required"]) == required
    assert set(node["properties"]) == required | optional
    assert node["additionalProperties"] is False
    typed = getattr(model, name)
    assert is_typeddict(typed)
    assert typed.__required_keys__ == required
    assert typed.__optional_keys__ == optional


def test_closed_value_sets_match_the_document() -> None:
    defs = SCHEMA["$defs"]
    kinds = ["catalog", "metadata", "manifest-list", "manifest", "data", "extract", "audit"]
    assert defs["FileKind"]["enum"] == kinds == list(get_args(model.FileKind))
    file_ops = ["write", "unreference", "delete"]
    assert defs["FileChange"]["properties"]["op"]["enum"] == file_ops
    assert list(get_args(model.FileOp)) == file_ops
    row_ops = ["insert", "update", "delete"]
    assert defs["RowChange"]["properties"]["op"]["enum"] == row_ops
    assert list(get_args(model.RowOp)) == row_ops
