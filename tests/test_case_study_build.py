"""docs/case-study/build.py: modular Markdown to one HTML page."""

import subprocess
import sys
from pathlib import Path

BUILD = Path(__file__).resolve().parents[1] / "docs" / "case-study" / "build.py"


def run(folder: Path, *extra: str):
    out = folder / "case-study.html"
    p = subprocess.run(
        [sys.executable, str(BUILD), "--dir", str(folder), "--out", str(out), *extra],
        capture_output=True,
        text=True,
    )
    return p, out


def make(tmp_path: Path, a_extra: str = "", b_extra: str = ""):
    (tmp_path / "figures").mkdir()
    (tmp_path / "figures" / "pic.png").write_bytes(b"x")
    (tmp_path / "index.md").write_text(
        "# Index\n\n- [Beta](02-beta.md)\n- [Alpha](01-alpha.md)\n", encoding="utf-8"
    )
    (tmp_path / "01-alpha.md").write_text(
        "# Alpha\n\n## First part\n\ntext\n\n"
        "| a | b |\n|---|---|\n| 1 | 2 |\n\n![p](figures/pic.png)\n" + a_extra,
        encoding="utf-8",
    )
    (tmp_path / "02-beta.md").write_text(
        "# Beta\n\n## Other part\n\n"
        "see [alpha](01-alpha.md#first-part) and [src](../../site/src/x.ts)\n" + b_extra,
        encoding="utf-8",
    )


def test_order_follows_index(tmp_path: Path):
    make(tmp_path)
    p, out = run(tmp_path)
    assert p.returncode == 0, p.stderr
    h = out.read_text(encoding="utf-8")
    assert h.index('id="02-beta"') < h.index('id="01-alpha"')


def test_h2_anchor_and_toc_entry(tmp_path: Path):
    make(tmp_path)
    _, out = run(tmp_path)
    h = out.read_text(encoding="utf-8")
    assert 'id="01-alpha--first-part"' in h
    assert 'href="#01-alpha--first-part"' in h


def test_cross_module_link_rewritten(tmp_path: Path):
    make(tmp_path)
    _, out = run(tmp_path)
    h = out.read_text(encoding="utf-8")
    assert 'href="#01-alpha--first-part"' in h
    assert "01-alpha.md#" not in h
    assert 'href="../../site' not in h and "../../site/src/x.ts" in h


def test_missing_figure_exits_1_naming_module(tmp_path: Path):
    make(tmp_path, a_extra="\n![gone](figures/nope.png)\n")
    p, _ = run(tmp_path)
    assert p.returncode == 1
    assert "01-alpha" in p.stderr and "nope.png" in p.stderr


def test_dead_inpage_link_exits_1(tmp_path: Path):
    make(tmp_path, b_extra="\n[x](03-gamma.md#y)\n")
    p, _ = run(tmp_path)
    assert p.returncode == 1 and "02-beta" in p.stderr


def test_table_and_figure_path_kept(tmp_path: Path):
    make(tmp_path)
    _, out = run(tmp_path)
    h = out.read_text(encoding="utf-8")
    assert "<table>" in h and 'src="figures/pic.png"' in h


def test_no_external_script(tmp_path: Path):
    make(tmp_path)
    _, out = run(tmp_path)
    assert "<script src" not in out.read_text(encoding="utf-8")
