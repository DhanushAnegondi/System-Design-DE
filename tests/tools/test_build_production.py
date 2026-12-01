"""site/scripts/build-production.mjs on a throwaway site with a stand-in for `next build`."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parents[2] / "site/scripts/build-production.mjs"
# Next exports a static site to distDir, except that for ".next" itself it exports to "out".
FAKE_NEXT = """
const fs = require("node:fs"), path = require("node:path");
const dist = process.env.NEXT_DIST_DIR || ".next";
const out = path.join(process.argv[3], dist === ".next" ? "out" : dist);
fs.mkdirSync(path.join(process.argv[3], ".next"), { recursive: true });
if (process.env.FAKE_EMPTY) process.exit(0);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), "new");
"""


def build(root: Path, **env: str) -> subprocess.CompletedProcess[str]:
    next_bin = root / "node_modules/next/dist/bin/next"
    next_bin.parent.mkdir(parents=True, exist_ok=True)
    next_bin.write_text(FAKE_NEXT, "utf-8")
    node = shutil.which("node")
    assert node
    clean = {k: v for k, v in os.environ.items() if k != "NEXT_DIST_DIR"}
    return subprocess.run(
        [node, str(SCRIPT)], cwd=root, env=clean | env, capture_output=True, text=True
    )


def old(root: Path, name: str) -> Path:
    page = root / name / "index.html"
    page.parent.mkdir(parents=True, exist_ok=True)
    page.write_text("old", "utf-8")
    return page


@pytest.mark.parametrize(
    ("env", "published"),
    [({}, "out"), ({"NEXT_DIST_DIR": ".next"}, "out"), ({"NEXT_DIST_DIR": ".next-a"}, ".next-a")],
)
def test_the_export_is_published(tmp_path: Path, env: dict[str, str], published: str) -> None:
    dev = old(tmp_path, ".next")
    done = build(tmp_path, **env)
    assert done.returncode == 0, done.stderr
    assert (tmp_path / published / "index.html").read_text("utf-8") == "new"
    assert dev.read_text("utf-8") == "old"  # the dev server's folder is left alone


def test_a_build_with_no_export_keeps_the_old_output(tmp_path: Path) -> None:
    page = old(tmp_path, "out")
    done = build(tmp_path, FAKE_EMPTY="1")
    assert done.returncode != 0
    assert "index.html" in done.stderr
    assert page.read_text("utf-8") == "old"
