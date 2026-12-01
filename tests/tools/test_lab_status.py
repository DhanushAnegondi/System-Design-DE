import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "lab_status.py"
FIXTURE = ROOT / "tests" / "tools" / "fixtures" / "lab"

# Written by hand from the fixture files.
EXPECTED = {
    # Newest verdict PASS (dated 2026-11-25); the approval of 2026-11-24 is older.
    "C1": {"light": "parity-passed", "dark": "draft"},
    # Undated first verdict, so the approval counts; the dark FAIL stays apart.
    "C2": {"light": "user-approved", "dark": "draft"},
    "C3": {"light": "user-approved", "dark": "draft"},
    # Approval without any review file.
    "C4": {"light": "draft", "dark": "draft"},
    "C5-stage": {"light": "draft", "dark": "draft"},
    "C6": {"light": "draft", "dark": "draft"},
    "C8": {"light": "parity-passed", "dark": "draft"},
    "C10": {"light": "draft", "dark": "draft"},
}


def run(script: Path, *args: str | Path) -> subprocess.CompletedProcess[str]:
    command = [sys.executable, str(script), *map(str, args)]
    return subprocess.run(command, capture_output=True, text=True, check=False)


def status(tmp_path: Path, reviews: Path, approvals: Path) -> dict[str, dict[str, str]]:
    out = tmp_path / "lab-status.json"
    done = run(SCRIPT, "--reviews", reviews, "--approvals", approvals, "--out", out)
    assert done.returncode == 0, done.stderr
    return json.loads(out.read_text(encoding="utf-8"))


def test_status_per_lab_id_and_theme(tmp_path: Path) -> None:
    assert status(tmp_path, FIXTURE / "reviews", FIXTURE / "approvals.md") == EXPECTED


def test_no_approvals_file_means_nothing_is_approved(tmp_path: Path) -> None:
    got = status(tmp_path, FIXTURE / "reviews", tmp_path / "absent.md")
    assert got["C2"]["light"] == got["C3"]["light"] == "parity-passed"
    assert "C4" not in got


def test_default_paths_are_the_repo_layout_and_output_is_stable(tmp_path: Path) -> None:
    # A copy of the layout with spaces and parentheses, as in the real path.
    repo = tmp_path / "re po (t)"
    (repo / "scripts").mkdir(parents=True)
    shutil.copy(SCRIPT, repo / "scripts")
    shutil.copytree(FIXTURE / "reviews", repo / "results" / "sprint-1" / "review" / "lab")
    (repo / "docs" / "lab").mkdir(parents=True)
    shutil.copy(FIXTURE / "approvals.md", repo / "docs" / "lab")
    out = repo / "site" / "src" / "generated" / "lab-status.json"

    first = run(repo / "scripts" / "lab_status.py")
    assert first.returncode == 0, first.stderr
    written = out.read_bytes()
    assert json.loads(written) == EXPECTED
    assert run(repo / "scripts" / "lab_status.py").returncode == 0
    assert out.read_bytes() == written


def test_missing_reviews_folder_exits_1_and_writes_nothing(tmp_path: Path) -> None:
    out = tmp_path / "lab-status.json"
    done = run(SCRIPT, "--reviews", tmp_path / "nowhere", "--out", out)
    assert done.returncode == 1
    assert "nowhere" in done.stderr
    assert not out.exists()


def test_default_reviews_folder_absent_means_no_reviews(tmp_path: Path) -> None:
    # The public copy of the repo ships no results/ folder; its build still runs this script.
    repo = tmp_path / "public"
    (repo / "scripts").mkdir(parents=True)
    shutil.copy(SCRIPT, repo / "scripts")
    done = run(repo / "scripts" / "lab_status.py")
    assert done.returncode == 0, done.stderr
    assert json.loads((repo / "site" / "src" / "generated" / "lab-status.json").read_text()) == {}


def test_unknown_verdict_word_exits_1(tmp_path: Path) -> None:
    reviews = tmp_path / "reviews"
    reviews.mkdir()
    (reviews / "C1-light.md").write_text("VERDICT: PASS\nVERDICT: MAYBE\n", encoding="utf-8")
    out = tmp_path / "lab-status.json"
    done = run(SCRIPT, "--reviews", reviews, "--out", out)
    assert done.returncode == 1
    assert "C1-light.md" in done.stderr
    assert not out.exists()


def test_bad_argument_exits_2() -> None:
    assert run(SCRIPT, "--nope").returncode == 2
