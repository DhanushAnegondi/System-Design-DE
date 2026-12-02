"""Architecture data file (P1-15, Q-01): docs/plan/04-data-and-engines.md section 6.1.

Expected values are hand-copied from section 6.1, ticket Q-01 in docs/plan/08-template-and-topics.md and
data/orders/captions/question-loads.yaml. Each broken fixture under tests/data/fixtures/ has one defect,
described in its first comment line.
"""

import subprocess
import sys
from pathlib import Path

import pytest
import yaml

from sdde.arch.validate import validate_architecture

ROOT = Path(__file__).parents[2]
FIXTURES = Path(__file__).parent / "fixtures"
REAL = ROOT / "data" / "orders" / "architecture" / "idempotent-hourly-orders-load.yaml"
SCRIPT = ROOT / "scripts" / "check_architecture.py"
NODES = {"scheduler", "postgres", "extract", "staging", "merge", "iceberg"}

# (fixture, the id its one message must name)
BROKEN = [
    ("architecture-broken-card.yaml", "postgres--no-such-card"),
    ("architecture-broken-edge.yaml", "ghost"),
    ("architecture-broken-duplicate.yaml", "staging"),
    ("architecture-broken-evidence-missing.yaml", "extract"),
    ("architecture-broken-evidence-bad.yaml", "merge"),
    ("architecture-broken-run-phase.yaml", "retry"),
    ("architecture-broken-trace.yaml", "question-missing"),
]


def run_cli(*args: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), *map(str, args)],
        capture_output=True,
        text=True,
        cwd=ROOT,
        check=False,
    )


def test_real_file_is_valid() -> None:
    assert validate_architecture(REAL) == []


def test_real_file_has_six_nodes_and_only_scheduler_is_docs_evidence() -> None:
    nodes = yaml.safe_load(REAL.read_text("utf-8"))["nodes"]
    assert {node["id"] for node in nodes} == NODES
    assert {node["id"] for node in nodes if node["evidence"] == "docs"} == {"scheduler"}


@pytest.mark.parametrize(("name", "named"), BROKEN)
def test_each_defect_gives_one_message_naming_its_id(name: str, named: str) -> None:
    problems = validate_architecture(FIXTURES / name)
    assert len(problems) == 1, problems
    assert named in problems[0], problems


def test_cli_default_run_checks_every_file_and_exits_0() -> None:
    result = run_cli()
    assert result.returncode == 0, result.stdout + result.stderr


def test_cli_accepts_the_real_file_and_exits_0() -> None:
    result = run_cli(REAL)
    assert result.returncode == 0, result.stdout + result.stderr


def test_cli_exits_1_and_names_the_problem_for_a_broken_file() -> None:
    result = run_cli(FIXTURES / "architecture-broken-card.yaml")
    assert result.returncode == 1
    assert "postgres--no-such-card" in result.stdout + result.stderr


def test_cli_exits_1_for_a_missing_file(tmp_path: Path) -> None:
    result = run_cli(tmp_path / "missing.yaml")
    assert result.returncode == 1
