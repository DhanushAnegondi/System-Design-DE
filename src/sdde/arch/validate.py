"""Check an architecture data file: docs/plan/04-data-and-engines.md section 6.1."""

# jsonschema ships partial type stubs.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportUnknownArgumentType=false

import json
from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[3]
SCHEMA_PATH = ROOT / "schema" / "architecture.schema.json"


def _where(data: Any, path: list[Any]) -> str:
    """'nodes merge evidence' for an error inside that item, so the message names its id."""
    if len(path) > 1 and isinstance(path[1], int):
        item = data[path[0]][path[1]]
        name = item.get("id", path[1]) if isinstance(item, dict) else path[1]
        return " ".join(map(str, [path[0], name, *path[2:]]))
    return " ".join(map(str, path)) or "file"


def validate_architecture(path: Path) -> list[str]:
    """One message per problem; an empty list means the file is valid."""
    try:
        data: Any = yaml.safe_load(path.read_text("utf-8"))
    except (OSError, ValueError, yaml.YAMLError) as exc:
        return [f"{path}: {exc}"]
    validator = Draft202012Validator(json.loads(SCHEMA_PATH.read_text("utf-8")))
    shape = [
        f"{_where(data, list(e.absolute_path))}: {e.message}" for e in validator.iter_errors(data)
    ]
    if shape:
        return shape

    problems: list[str] = []
    nodes = {node["id"] for node in data["nodes"]}
    ids: set[str] = set()
    # Variants list node and edge ids together, so the two share one id space.
    for item in [*data["nodes"], *data["edges"]]:
        if item["id"] in ids:
            problems.append(f"duplicate id {item['id']}")
        ids.add(item["id"])
        for card in item["cards"]:
            tool, slug = card.split("--", 1)
            if not (ROOT / "content" / "sources" / tool / f"{slug}.md").is_file():
                problems.append(f"{item['id']}: no source card {card}")
    for edge in data["edges"]:
        for end in (edge["from"], edge["to"]):
            if end not in nodes:
                problems.append(f"edge {edge['id']}: {end} is not a node")

    for step, names in data.get("steps", {}).items():
        problems += [f"step {step}: {n} is not a node or edge" for n in names if n not in ids]

    phases: dict[str, set[str]] = {}  # trace id to its phase ids
    for variant in (v for v in data["variants"] if v["axis"] == "load"):
        for name in [*variant["active"], *variant["dimmed"], *variant["hidden"]]:
            if name not in ids:
                problems.append(f"variant {variant['id']}: {name} is not a node or edge")
        trace = ROOT / "data" / "orders" / "captured" / "traces" / f"{variant['trace']}.json"
        if not trace.is_file():
            problems.append(f"variant {variant['id']}: no trace {variant['trace']}")
            continue
        found = json.loads(trace.read_text("utf-8"))["phases"]
        phases[variant["trace"]] = {phase["id"] for phase in found}
    for variant in (v for v in data["variants"] if v["axis"] == "run"):
        for trace_id, known in phases.items():
            if variant["phase"] not in known:
                problems.append(
                    f"variant {variant['id']}: {trace_id} has no phase {variant['phase']}"
                )
    return problems
