import importlib
import re
import subprocess
import sys
from pathlib import Path
from types import ModuleType

import pytest

ROOT = Path(__file__).resolve().parents[2]
# Hand-copied from docs/plan/04-data-and-engines.md section 4, not read from the Makefile.
NOT_BUILT = [
    "check",
    "site-build",
    "results",
]


def run(*args: str | Path, cwd: Path = ROOT) -> subprocess.CompletedProcess[str]:
    return subprocess.run([str(a) for a in args], cwd=cwd, capture_output=True, text=True)


def test_make_doctor_prints_versions_and_path_quoting() -> None:
    result = run("make", "doctor")
    assert result.returncode == 0, result.stdout + result.stderr
    for tool in ("python", "uv", "make", "docker", "node"):
        assert re.search(rf"^{tool}\s+.*\d+\.\d+\.\d+", result.stdout, re.M), tool
    assert re.search(r"^path quoting\s+OK", result.stdout, re.M)


def test_path_quoting_survives_spaces_and_parentheses(tmp_path: Path) -> None:
    root = tmp_path / "System Design ( DE )"
    root.mkdir()
    code = (
        "import sys; sys.path.insert(0, sys.argv[1]); import doctor; from pathlib import Path; "
        "doctor.check_path_quoting(Path(sys.argv[2]))"
    )
    result = run(sys.executable, "-c", code, ROOT / "scripts", root)
    assert result.returncode == 0, result.stderr
    assert list(root.iterdir()) == [], "probe file or data/ left behind"


def load_doctor(monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    monkeypatch.setattr(sys, "path", [str(ROOT / "scripts"), *sys.path])
    return importlib.import_module("doctor")


def test_doctor_fails_when_a_tool_is_missing(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    doctor = load_doctor(monkeypatch)
    real = doctor.tool_version

    def no_docker(name: str) -> str | None:
        return None if name == "docker" else real(name)

    # Only docker is hidden: make and its shell stay on PATH, so path quoting still passes.
    monkeypatch.setattr(doctor, "tool_version", no_docker)
    code = doctor.main()
    out = capsys.readouterr().out
    assert code == 1, out
    assert re.search(r"^docker\s+MISSING", out, re.M)
    assert re.search(r"^path quoting\s+OK", out, re.M)


def test_doctor_fails_when_path_quoting_fails(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    doctor = load_doctor(monkeypatch)

    def broken(root: Path) -> None:
        raise RuntimeError("make could not read the probe")

    def present(name: str) -> str:
        return "1.2.3"

    monkeypatch.setattr(doctor, "tool_version", present)
    monkeypatch.setattr(doctor, "check_path_quoting", broken)
    code = doctor.main()
    out = capsys.readouterr().out
    assert code == 1, out
    assert re.search(r"^path quoting\s+FAIL", out, re.M)


def test_setup_quotes_the_site_path() -> None:
    result = run("make", "--dry-run", "setup")
    assert result.returncode == 0, result.stderr
    assert re.search(r'^cd "[^"]+/site" && npm ci$', result.stdout, re.M), result.stdout


@pytest.mark.parametrize("target", NOT_BUILT)
def test_unbuilt_target_exits_2(target: str) -> None:
    result = run("make", target)
    assert result.returncode == 2
    assert f"{target}: not built" in result.stdout


@pytest.mark.parametrize("target", ["doctor", "setup", "test"])
def test_built_target_exists(target: str) -> None:
    result = run("make", "--dry-run", target)
    assert result.returncode == 0, result.stderr
    assert "not built" not in result.stdout
