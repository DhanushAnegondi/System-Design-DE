"""A test loop over files or matches passes when there are none, so the list needs an assert first
(playbook/errors-and-patterns.md, 5). The site's twin is site/tests/unit/test-strength.test.ts.
"""

import ast
import re
from pathlib import Path

ROOT = Path(__file__).parents[2]
FOUND = re.compile(r"\.(glob|rglob|iterdir|findall|finditer)\(")


def _names(node: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}


def unguarded_loops(code: str) -> list[str]:
    """The test functions with an asserting loop over found items and no earlier assert on them."""
    bad: list[str] = []
    for test in ast.walk(ast.parse(code)):
        if not (isinstance(test, ast.FunctionDef) and test.name.startswith("test_")):
            continue
        nodes = list(ast.walk(test))
        made = {
            name: ast.unparse(a.value)
            for a in nodes
            if isinstance(a, ast.Assign)
            for target in a.targets
            for name in _names(target)
        }
        asserts = [a for a in nodes if isinstance(a, ast.Assert)]
        for loop in nodes:
            if not isinstance(loop, ast.For) or not any(a in ast.walk(loop) for a in asserts):
                continue
            names = _names(loop.iter)
            text = " ".join([ast.unparse(loop.iter), *(made.get(n, "") for n in names)])
            if FOUND.search(text) and not any(
                a.lineno < loop.lineno and names & _names(a) for a in asserts
            ):
                bad.append(test.name)
    return bad


# Known ones. Never add to this; delete a line when fixed.
DEBT = {
    "capture/test_cdc.py::test_versions_command_and_pinned_images_are_recorded_without_machine_paths",
    "capture/test_delta.py::test_no_machine_path_or_user_name_in_any_output",
    "capture/test_kafka.py::test_versions_command_and_pinned_image_are_recorded_without_machine_paths",
    "tools/test_site_data.py::test_snapshot_ids_in_json_views_are_strings_with_exact_digits",
}

SEEDED = """
def test_bare():
    for path in FOLDER.rglob("*.json"):
        assert path.read_text()

def test_named_first():
    cards = sorted(ROOT.glob("*.md"))
    for card in cards:
        assert card

def test_held():
    cards = sorted(ROOT.glob("*.md"))
    assert cards
    for card in cards:
        assert card

def test_literal():
    for word in ("a", "b"):
        assert word
"""


def test_names_each_loop_that_could_run_zero_times_and_still_pass() -> None:
    assert unguarded_loops(SEEDED) == ["test_bare", "test_named_first"]


def test_no_new_unguarded_loop() -> None:
    found = {
        f"{path.relative_to(ROOT / 'tests').as_posix()}::{name}"
        for path in (ROOT / "tests").rglob("test_*.py")
        for name in unguarded_loops(path.read_text("utf-8"))
    }
    assert sorted(found - DEBT) == []
    assert sorted(DEBT - found) == []
