"""Sizing estimates for a topic, from the assumptions and formulas in its assumptions.yaml."""

import ast
import json
import math
import operator
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import cast

import yaml

CONSTANTS: dict[str, float] = {"hours_per_day": 24}
OPERATORS: dict[type[ast.operator], Callable[[float, float], float]] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,  # pyright: ignore[reportUnknownMemberType]
    ast.Pow: operator.pow,  # pyright: ignore[reportUnknownMemberType]
}


def _ceil(value: float) -> int:
    """Float noise (100.00000000000001) must not round up to the next whole file."""
    return math.ceil(round(value, 9))


FUNCTIONS: dict[str, Callable[..., float]] = {
    "min": min,
    "max": max,
    "ceil": _ceil,
}
# A unit is "quantity" or "quantity/period". Add a word here when a topic needs it.
# shortcut: units are checked by name, not dimensionally; do that if a wrong unit ever ships.
QUANTITIES = {
    *("rows", "events", "bytes", "files", "snapshots", "partitions", "messages", "usd"),
    *("MiB", "minutes", "runs"),  # change data capture
}
PERIODS = {"second", "hour", "day", "month", "year", "row", "event", "message"}


class EstimateError(Exception):
    """The assumptions file is missing, or holds an unusable input or formula."""


@dataclass(frozen=True, slots=True)
class Model:
    path: Path
    inputs: dict[str, float]
    formulas: dict[str, dict[str, object]]
    terms: dict[str, object]  # name -> the words after its number


def _mapping(path: Path, document: object, key: str) -> dict[str, object]:
    block = cast("dict[str, object]", document).get(key) if isinstance(document, dict) else None
    if not isinstance(block, dict) or not block:
        raise EstimateError(f"{path}: no '{key}' mapping")
    return cast("dict[str, object]", block)


def load(path: Path) -> Model:
    try:
        document: object = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, yaml.YAMLError) as exc:
        raise EstimateError(f"cannot read {path}: {exc}") from exc
    inputs: dict[str, float] = {}
    for name, value in _mapping(path, document, "estimation").items():
        # bool is an int in Python; YAML "true" is not a quantity.
        if type(value) not in (int, float) or not 0 < cast("float", value) < math.inf:
            raise EstimateError(
                f"{path}: estimation.{name} must be a positive number, got {value!r}"
            )
        inputs[name] = cast("float", value)
    formulas: dict[str, dict[str, object]] = {}
    for name, entry in _mapping(path, document, "estimates").items():
        if not isinstance(entry, dict):
            raise EstimateError(f"{path}: estimates.{name}: expected {{expr, unit, note}}")
        formulas[name] = cast("dict[str, object]", entry)
    words = cast("dict[str, object]", document).get("terms")
    terms = {} if words is None else _mapping(path, document, "terms")
    if not all(isinstance(v, str) for v in terms.values()):
        raise EstimateError(f"{path}: terms must be strings")
    return Model(path, inputs, formulas, terms)


def _evaluate(node: ast.expr, known: dict[str, float], used: dict[str, float]) -> float:
    """Walk the few node types allowed; anything else is an error. Floats, so ** cannot hang."""
    match node:
        case ast.Constant(value=int() | float() as number) if type(number) is not bool:
            return float(number)
        case ast.Name(id=name):
            if name not in known:
                raise EstimateError(f"unknown name {name!r}")
            used[name] = known[name]
            return float(known[name])
        case ast.BinOp(left=left, op=op, right=right) if type(op) in OPERATORS:
            return OPERATORS[type(op)](_evaluate(left, known, used), _evaluate(right, known, used))
        case ast.Call(func=ast.Name(id=name), args=args, keywords=[]) if name in FUNCTIONS:
            return float(FUNCTIONS[name](*[_evaluate(a, known, used) for a in args]))
        case _:
            raise EstimateError(f"not allowed: {ast.unparse(node)}")


def _shown(value: float) -> float:
    """Two decimals, or four significant digits under 1, so a small rate does not print as 0."""
    rounded = float(f"{value:.4g}") if abs(value) < 1 else round(value, 2)
    return int(rounded) if rounded.is_integer() else rounded


def _result(
    name: str, entry: dict[str, object], known: dict[str, float], shown: dict[str, float]
) -> tuple[dict[str, object], float]:
    if name in known or name in FUNCTIONS:
        raise EstimateError("the name is already taken")
    expr, unit, note = entry.get("expr"), entry.get("unit"), entry.get("note")
    if not isinstance(expr, str) or not isinstance(unit, str):
        raise EstimateError("needs 'expr' and 'unit' strings")
    quantity, slash, period = unit.partition("/")
    if quantity not in QUANTITIES or (slash and period not in PERIODS):
        raise EstimateError(f"unknown unit {unit!r}")
    used: dict[str, float] = {}
    try:
        value: object = _evaluate(ast.parse(expr, mode="eval").body, known, used)
    except (SyntaxError, ValueError, TypeError, ArithmeticError, RecursionError) as exc:
        raise EstimateError(f"cannot evaluate {expr!r}: {exc}") from exc
    # A negative number to a fractional power is complex.
    if not isinstance(value, float) or not math.isfinite(value):
        raise EstimateError(f"{expr!r} is not a finite real number")
    result: dict[str, object] = {
        "id": name,
        "value": _shown(value),
        "unit": unit,
        "formula": expr,
        "inputs": {k: shown.get(k, v) for k, v in used.items()},
    }
    if note is not None:
        result["note"] = note
    label, decides = entry.get("label"), entry.get("decides")
    if label is not None:
        if not isinstance(label, str):
            raise EstimateError("'label' must be a string")
        result["label"] = label
    if decides is not None:
        words = cast("dict[str, object]", decides) if isinstance(decides, dict) else {}
        if not all(isinstance(words.get(k), str) for k in ("headline", "text")):
            raise EstimateError("'decides' needs 'headline' and 'text' strings")
        result["decides"] = words
    return result, value


def estimate(model: Model) -> list[dict[str, object]]:
    """Evaluate in file order; a formula may use inputs, constants and earlier results."""
    known = {**model.inputs, **CONSTANTS}
    shown: dict[str, float] = {}
    results: list[dict[str, object]] = []
    for name, entry in model.formulas.items():
        try:
            result, exact = _result(name, entry, known, shown)
        except EstimateError as exc:
            raise EstimateError(f"{model.path}: estimates.{name}: {exc}") from exc
        results.append(result)
        known[name], shown[name] = exact, cast("float", result["value"])
    return results


def render(model: Model) -> bytes:
    document: dict[str, object] = {"estimates": estimate(model)}
    if model.terms:
        document["terms"] = model.terms
    return (json.dumps(document, indent=2) + "\n").encode()
