"""scripts/check_site.py: the checkable parts of docs/plan/10-curriculum-and-finish.md section 4.1.

Section ids are hand-copied from sections 3.1 and 3.2.
"""

import hashlib
import importlib
import json
import os
import sys
from itertools import groupby
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
import yaml

ROOT = Path(__file__).parents[2]
SECTIONS = {
    "concept": "head need walk flow size checks prod practice made sources",
    "question": "prompt req size arch model transform quality observe resilience scale practice "
    "made sources",
}
# Walkthrough and troubleshooting pages use the question template and its route.
SECTIONS["walkthrough"] = SECTIONS["troubleshooting"] = SECTIONS["question"]
ROUTES = {k: "concepts" if k == "concept" else "questions" for k in SECTIONS}
QUESTION = "<div data-reveal data-practice-question><br/>q</div>"
PRACTICE = QUESTION * 3


def script(name: str = "check_site") -> ModuleType:
    if str(ROOT / "scripts") not in sys.path:
        sys.path.insert(0, str(ROOT / "scripts"))
    return importlib.import_module(name)


def put(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, "utf-8")


def html(kind: str, drop: str = "", practice: str = PRACTICE) -> str:
    body = "".join(
        f'<div data-section="{s}">{practice if s == "practice" else "<div data-walkthrough-stage>stage</div>" if s == "walk" else "<p>text</p>"}</div>'
        for s in SECTIONS[kind].split()
        if s != drop
    )
    return f"<html><body><main>{body}</main></body></html>"


# One line per card, as tests/tools/test_check_cards.py pins check_cards.py's report.
VERIFIED = "passed iceberg/x.md (page read 2026-11-26)\n"


@pytest.fixture(autouse=True)
def report(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    lines = [VERIFIED]

    def fake(root: Path) -> str:
        return "".join(lines)

    monkeypatch.setattr(script(), "card_report", fake)
    return lines


def make_repo(root: Path, kind: str = "concept", evidence: str = "captured") -> Path:
    topic = {
        "id": "A1",
        "slug": "demo",
        "title": "Demo",
        "type": kind,
        "track": "storage",
        "promise": "p",
        "evidence": "cap",
        "ord": 1,
        "status": "approved",
    }
    put(root / "content/curriculum.yaml", yaml.safe_dump({"sections": [{"id": "storage"}], "topics": [topic]}))
    put(root / "content/made-pages.txt", "demo\n")
    entry: dict[str, Any] = {
        "title": "Demo",
        "summary": "s",
        "tool": "iceberg",
        "register": "explainer",
        "dataset": "orders",
        "traces": ["t1"],
        "cards": ["iceberg--x"],
        "components": ["C1"],
        "versions": {"iceberg": "1.12.0"},
        "evidence": evidence,
        "listing": {"media": {"src": "/stills/demo.png", "alt": "a"}},
    }
    if kind == "question":
        entry |= {"prompt_type": "t", "pattern": "p", "format": "f", "minutes": 20}
        entry["architecture"] = {"id": "demo"}
    put(root / "content/registry/demo.yaml", yaml.safe_dump(entry))
    put(root / "content/sources/iceberg/x.md", "---\nid: iceberg--x\nquote: q\n---\n")
    put(root / f"site/out/{ROUTES[kind]}/demo/index.html", html(kind))
    block = {"captured": {"at": "2026-11-26T00:00:00Z"}}
    trace: dict[str, Any] = block if evidence == "captured" else {}
    put(root / "site/src/generated/traces/t1.json", json.dumps(trace))
    return root


def run(root: Path, *args: str) -> int:
    return script().main(["--root", str(root), *args])


def problems(root: Path, capsys: pytest.CaptureFixture[str], *args: str) -> str:
    assert run(root, *args) == 1
    return capsys.readouterr().out


@pytest.mark.parametrize(
    "kind,evidence",
    [
        ("concept", "captured"),
        ("concept", "docs"),
        ("question", "captured"),
        ("walkthrough", "captured"),
        ("troubleshooting", "captured"),
    ],
)
def test_a_complete_page_passes(tmp_path: Path, kind: str, evidence: str) -> None:
    root = make_repo(tmp_path, kind, evidence)
    assert run(root) == 0
    assert run(root, "--slug", "demo") == 0
    assert run(root, "--final") == 0


@pytest.mark.parametrize("section", ["size", "flow"])
def test_a_concept_page_may_leave_out_size_and_flow(tmp_path: Path, section: str) -> None:
    root = make_repo(tmp_path)
    put(root / "site/out/concepts/demo/index.html", html("concept", drop=section))
    assert run(root) == 0


def test_a_concept_size_block_that_is_there_still_needs_text(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    page = html("concept", drop="size").replace("</main>", '<div data-section="size"></div></main>')
    put(root / "site/out/concepts/demo/index.html", page)
    assert 'demo: data-section="size" is empty' in problems(root, capsys)


def test_a_page_with_two_size_blocks_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path, "question")
    twice = '<div data-section="size">more</div></main>'
    put(root / "site/out/questions/demo/index.html", html("question").replace("</main>", twice))
    assert 'demo: 2 data-section="size", 1 allowed' in problems(root, capsys)


@pytest.mark.parametrize("kind", SECTIONS)
def test_each_missing_template_section_is_named(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], kind: str
) -> None:
    root = make_repo(tmp_path, kind)
    page = root / f"site/out/{ROUTES[kind]}/demo/index.html"
    optional = {"size", "flow"} if kind == "concept" else set()
    for section in [s for s in SECTIONS[kind].split() if s not in optional]:
        # A marker inside a script payload is not a section.
        payload = f'<script>"<div data-section=\\"{section}\\">"</script>'
        put(page, html(kind, drop=section) + payload)
        assert f'demo: no data-section="{section}"' in problems(root, capsys)


def test_a_page_with_no_built_route_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    (root / "site/out/concepts/demo/index.html").unlink()
    assert "demo: no built route" in problems(root, capsys)


@pytest.mark.parametrize(
    "practice,expected",
    [
        (QUESTION * 2, "2 practice questions"),
        (QUESTION * 2 + "<p data-practice-question>q</p>", "1 practice questions with no Reveal"),
    ],
)
def test_thin_practice_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], practice: str, expected: str
) -> None:
    root = make_repo(tmp_path)
    put(root / "site/out/concepts/demo/index.html", html("concept", practice=practice))
    assert expected in problems(root, capsys)


def test_practice_outside_the_practice_section_does_not_count(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    page = html("concept", practice="<div><br/></div>").replace("</main>", f"{PRACTICE}</main>")
    put(root / "site/out/concepts/demo/index.html", page)
    out = problems(root, capsys)
    assert "0 practice questions" in out


def test_a_cite_with_no_card_fails(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    root = make_repo(tmp_path)
    (root / "content/sources/iceberg/x.md").unlink()
    assert "demo: no source card iceberg--x" in problems(root, capsys)


@pytest.mark.parametrize(
    "line",
    [
        "",
        "failed iceberg/x.md: quote not on the page\n",
        "unchecked iceberg/x.md: not cached\n",
        "passed iceberg/x.md\n",  # no cache date
        "passed iceberg/other.md (page read 2026-11-26)\n",
    ],
)
def test_a_cite_whose_quote_was_not_found_on_the_page_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], report: list[str], line: str
) -> None:
    report[:] = [line]
    expected = "demo: card iceberg--x not verified by check_cards.py"
    assert expected in problems(make_repo(tmp_path), capsys)


def test_a_no_quote_card_counts_only_when_its_id_is_listed(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
    report: list[str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    report[:] = ["no-quote iceberg/x.md\n"]
    root = make_repo(tmp_path)
    assert "card iceberg--x not verified" in problems(root, capsys)
    monkeypatch.setattr(script(), "NOT_STATED", {"iceberg--x"})
    assert run(root) == 0
    assert "note: demo: card iceberg--x has no quote" in capsys.readouterr().out


@pytest.mark.parametrize("inner", ["", " <script>x</script> "])
def test_an_empty_section_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], inner: str
) -> None:
    root = make_repo(tmp_path)
    empty = f'<div data-section="need">{inner}</div></main>'
    page = html("concept", drop="need").replace("</main>", empty)
    put(root / "site/out/concepts/demo/index.html", page)
    assert 'demo: data-section="need" is empty' in problems(root, capsys)


def test_a_build_older_than_its_source_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    source = root / "site/src/content/concepts/demo.mdx"
    put(source, "text")
    built = root / "site/out/concepts/demo/index.html"
    os.utime(built, (1000, 1000))
    os.utime(source, (2000, 2000))
    assert "demo: built page is older than demo.mdx" in problems(root, capsys)
    os.utime(source, (500, 500))
    assert run(root) == 0


def test_the_real_card_report_is_what_the_parser_reads(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.undo()  # the autouse fake
    url, quote = "https://kafka.apache.org/sdde-test-page", "one two three four five six"
    front = "---\nid: {}\nurl: {}\nquote: {}\n---\n"
    put(tmp_path / "content/sources/t/good.md", front.format("t--good", url, quote))
    put(tmp_path / "content/sources/t/bad.md", front.format("t--bad", url, "not " + quote))
    # card_report has no --cache option, so seed the repo's cache with one entry and remove it.
    copy = ROOT / ".cache" / "cards" / f"{hashlib.sha256(url.encode()).hexdigest()[:32]}.json"
    try:
        put(copy, json.dumps({"url": url, "fetched": "2026-11-26", "text": quote}))
        assert script()._cards(tmp_path) == {"t--good": True, "t--bad": False}
    finally:
        copy.unlink(missing_ok=True)


@pytest.mark.parametrize(
    "evidence,trace,expected",
    [
        ("captured", "{}", "trace t1 has no captured block"),
        ("captured", None, "trace t1 is not in site/src/generated"),
        ("docs", '{"captured": {"at": "x"}}', "docs page, but trace t1 has a captured block"),
    ],
)
def test_the_evidence_label_matches_the_traces(
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
    evidence: str,
    trace: str | None,
    expected: str,
) -> None:
    root = make_repo(tmp_path, evidence=evidence)
    path = root / "site/src/generated/traces/t1.json"
    if trace is None:
        path.unlink()
    else:
        put(path, trace)
    assert expected in problems(root, capsys)


def test_a_captured_page_with_no_trace_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    entry = root / "content/registry/demo.yaml"
    put(entry, entry.read_text("utf-8").replace("- t1", "[]").replace("traces:\n[]", "traces: []"))
    assert "captured page with no trace" in problems(root, capsys)


def test_final_needs_every_topic_approved_and_built(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    path = root / "content/curriculum.yaml"
    data = yaml.safe_load(path.read_text("utf-8"))
    data["topics"][0]["status"] = "draft"
    data["topics"].append(data["topics"][0] | {"id": "A2", "slug": "later", "status": "planned"})
    put(path, yaml.safe_dump(data))
    assert run(root) == 0  # a topic with no page yet is not an error before the finish
    out = problems(root, capsys, "--final")
    for expected in (
        "demo: status is draft, not approved",
        "later: status is planned, not approved",
        "later: no registry entry",
        "later: no built route",
    ):
        assert expected in out


def test_an_unknown_slug_fails(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert "nope: not in content/curriculum.yaml" in problems(
        make_repo(tmp_path), capsys, "--slug", "nope"
    )


@pytest.mark.parametrize(
    "change,expected",
    [
        ({"id": "A2", "slug": "demo"}, "duplicate slug"),
        ({"id": "A1", "slug": "b"}, "duplicate id"),
        ({"id": "A2", "slug": "b", "type": "essay"}, "type"),
        ({"id": "A2", "slug": "b", "status": "done"}, "status"),
        ({"id": "A2", "slug": "b", "track": "nowhere"}, "track"),
    ],
)
def test_a_broken_curriculum_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], change: dict[str, str], expected: str
) -> None:
    root = make_repo(tmp_path)
    path = root / "content/curriculum.yaml"
    data = yaml.safe_load(path.read_text("utf-8"))
    data["topics"].append(data["topics"][0] | change)
    put(path, yaml.safe_dump(data))
    assert run(root) == 1
    assert expected in capsys.readouterr().err


def test_the_curriculum_holds_the_rows_of_the_plans_by_track() -> None:
    topics = script("site_data").curriculum(ROOT)
    data = yaml.safe_load((ROOT / "content/curriculum.yaml").read_text("utf-8"))
    sections = [s["id"] for s in data["sections"]]
    assert [k for k, _ in groupby(t["track"] for t in topics)] == sections  # one block per track
    assert sorted(t["ord"] for t in topics) == list(range(1, len(topics) + 1))
    # Section 8: the first 12 to build or finish.
    first = [t["id"] for t in sorted(topics, key=lambda t: t["ord"])][:12]
    assert first == "G1 A2 D4 H1 H2 A1 H4 H5 I1 D1 B2 C1".split()
    by_id = {t["id"]: t for t in topics}
    assert "B5" not in by_id
    assert [(by_id[i]["slug"], by_id[i]["status"]) for i in ("G1", "A2", "D4")] == [
        ("idempotent-hourly-orders-load", "draft"),
        ("iceberg-one-commit", "draft"),
        ("source-target-reconciliation", "planned"),
    ]
    assert {by_id[f"F{n}"]["type"] for n in range(1, 6)} == {"concept"}
    # J1 was the Uber walkthrough until the user replaced it (DL-CUR-J1J2).
    assert (by_id["J1"]["type"], by_id["G2"]["type"]) == ("question", "troubleshooting")


@pytest.mark.parametrize("kind", SECTIONS)
def test_a_page_not_in_made_pages_needs_no_made_section(tmp_path: Path, kind: str) -> None:
    root = make_repo(tmp_path, kind)
    put(root / "content/made-pages.txt", "another\n")
    put(root / f"site/out/{ROUTES[kind]}/demo/index.html", html(kind, drop="made"))
    assert run(root) == 0


@pytest.mark.parametrize(
    "page",
    [
        html("concept"),  # the section the template draws
        html("concept", drop="made").replace("</main>", "<h2>How this was made</h2></main>"),
    ],
)
def test_a_page_not_in_made_pages_may_not_have_it(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], page: str
) -> None:
    root = make_repo(tmp_path)
    put(root / "content/made-pages.txt", "demo-two\n")  # a longer slug does not list "demo"
    put(root / "site/out/concepts/demo/index.html", page)
    expected = 'demo: "How this was made" on a page not in content/made-pages.txt'
    assert expected in problems(root, capsys)


def test_a_markdown_table_left_as_pipe_text_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_repo(tmp_path)
    raw = "<p>| Workload | Check | |---|---| | Spark | skew |</p></main>"
    put(root / "site/out/concepts/demo/index.html", html("concept").replace("</main>", raw))
    assert "demo: a markdown table was built as plain text (|---)" in problems(root, capsys)

def test_concept_walkthrough_needs_a_stage(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    root = make_repo(tmp_path)
    page = root / "site/out/concepts/demo/index.html"
    put(page, html("concept").replace(' data-walkthrough-stage', ''))
    assert 'demo: walkthrough has no stage' in problems(root, capsys)


@pytest.mark.parametrize(
    "link", ['<a href="https://example.org/doc">1</a>', '<a href="#src-iceberg--x">1</a>']
)
def test_a_source_link_in_page_content_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], link: str
) -> None:
    root = make_repo(tmp_path)
    page = root / "site/out/concepts/demo/index.html"
    put(page, html("concept").replace("</main>", f"<p>{link}</p></main>"))
    assert "demo: a source link outside Deep dive" in problems(root, capsys)


@pytest.mark.parametrize(("count", "fails"), [(10, False), (11, True)])
def test_deep_dive_holds_at_most_10_links(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], count: int, fails: bool
) -> None:
    root = make_repo(tmp_path)
    page = root / "site/out/concepts/demo/index.html"
    links = '<a href="https://example.org/d">d</a>' * count
    sources = '<div data-section="sources"><p>text</p>'
    put(page, html("concept").replace(sources, sources + links))
    assert run(root) == int(fails)
    found = capsys.readouterr().out
    assert ("demo: 11 links in Deep dive, 10 allowed" in found) is fails
    assert "outside Deep dive" not in found


SAID = "The slot keeps every change until the connector confirms it."


def with_body(root: Path, extra: str) -> None:
    page = html("concept").replace("</main>", f"{extra}</main>")
    put(root / "site/out/concepts/demo/index.html", page)


@pytest.mark.parametrize(
    "extra",
    [
        f"<p>{SAID}</p><p>{SAID}</p>",
        f"<p>{SAID}</p><div><svg><text><tspan>The slot keeps every change </tspan>"
        "<tspan>until the connector confirms it.</tspan></text></svg></div>",
        f"<p>First part. {SAID}</p><ul><li><b>The slot</b> keeps every change until the "
        "connector confirms it.</li></ul>",
        f"<div hidden><p>{SAID}</p><p>{SAID}</p></div>",
        f'<p>{SAID}</p><div class="sm:hidden"><p>{SAID}</p></div>',  # both are on a phone
        f'<p>{SAID}</p><div class="hidden sm:block"><p>{SAID}</p></div>',  # both are on a desk
        f"<table><tr><td>{SAID}</td></tr><tr><td>{SAID}</td></tr></table>",
    ],
)
def test_a_sentence_a_reader_sees_twice_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], extra: str
) -> None:
    root = make_repo(tmp_path)
    with_body(root, extra)
    assert f'demo: repeated sentence: "{SAID}"' in problems(root, capsys)


@pytest.mark.parametrize(
    "extra",
    [
        f"<p>{SAID}</p><div hidden><p>{SAID}</p></div>",  # static view, interactive view
        # the wide composition and the phone one
        f'<div class="hidden sm:block"><p>{SAID}</p></div><div class="sm:hidden"><p>{SAID}</p></div>',  # noqa: E501
        f'<div class="max-sm:hidden"><p>{SAID}</p></div><div class="sm:hidden"><p>{SAID}</p></div>',
        f"<table><tr><td>{SAID}</td><td>{SAID}</td></tr></table>",  # one row compares two runs
        f'<p>{SAID}</p><p class="sr-only">{SAID}</p><svg><desc>{SAID}</desc></svg>',
        f"<nav><p>{SAID}</p></nav><p>{SAID}</p><pre><p>{SAID}</p></pre><code>{SAID}</code>",
        f"<script>{SAID} {SAID}</script><p>{SAID}</p>",
        f'<svg class="sd-board-wide"><text>{SAID}</text></svg>'  # a board and its phone drawing
        f'<div class="sd-board-stacked"><p>{SAID}</p></div>',
        f'<svg><text class="sd-board-code">{SAID}</text><g data-sql=""><text>{SAID}</text></g>'
        f'<text class="sd-board-code">{SAID}</text></svg>',
        f"<p>{SAID}</p><dialog><p>{SAID}</p></dialog>",  # closed, so not on screen
        "<p>Five words are not enough.</p><p>Five words are not enough.</p>",
    ],
)
def test_what_a_reader_never_sees_twice_passes(tmp_path: Path, extra: str) -> None:
    root = make_repo(tmp_path)
    with_body(root, extra)
    assert run(root) == 0


def test_a_table_delimiter_the_reader_does_not_see_passes(tmp_path: Path) -> None:
    root = make_repo(tmp_path)
    with_body(root, '<script>const s="|---|";</script><pre><code>|---|</code></pre><p>ok</p>')
    assert run(root) == 0


@pytest.mark.parametrize(
    "source,text",
    [
        ("site/src/content/arch/demo.ts", 'cards: ["iceberg--x", "iceberg--todo"]'),
        ("site/src/content/concepts/demo.mdx", 'Said.<Cite id="iceberg--x iceberg--todo" />'),
    ],
)
def test_a_card_cited_outside_the_registry_list_is_checked_too(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], source: str, text: str
) -> None:
    root = make_repo(tmp_path)
    put(root / source, text)
    os.utime(root / "site/out/concepts/demo/index.html", (2_000_000_000, 2_000_000_000))
    assert "demo: no source card iceberg--todo" in problems(root, capsys)
    # A placeholder card: the file is there, check_cards.py never found its quote.
    put(root / "content/sources/iceberg/todo.md", "---\nid: iceberg--todo\nquote: TODO\n---\n")
    assert "demo: card iceberg--todo not verified by check_cards.py" in problems(root, capsys)
