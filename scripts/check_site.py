"""The finish predicate of docs/plan/10-curriculum-and-finish.md section 4.1, over the built site.

Checks every page with a registry entry. --slug checks one topic. --final checks every curriculum
row and needs each approved. Build first: site/out is read as it is.

Not checked here: slop and first-five-minutes scores, light and dark approval, the test and build
runs, the run report.

Markup a built page carries: data-section="<id>" per template section, and inside the practice
section data-practice-question on each question and data-reveal on each Reveal. A section holds
text, and every question element is itself a Reveal. The "made" section ("How this was made") is
required of the slugs in content/made-pages.txt and refused on any other page (playbook W13).
External links sit only in the sources section
("Deep dive"), 10 at most, and no #src- citation link is left. No sentence of MIN_WORDS words or
more is shown twice on a phone or on a desk. A hidden or inert block (the other view) is read on
its own. A block made for one width is read with what every width shows, not with the other
width's block. The cells of one table row compare results, so they may read the same.
The repeat check covers the sampled widths only (phone and desk), not every width between breakpoints.
"""

import argparse
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from site_data import ROOT, curriculum, registry

from sdde.trace.build import BuildError

# Sections 3.1 and 3.2. Walkthrough and troubleshooting pages use the question template and route.
CONCEPT = "head need walk flow size checks prod practice made sources".split()  # noqa: SIM905
QUESTION = (  # noqa: SIM905
    "prompt req size arch model transform quality observe resilience scale practice made sources"
).split()
SECTIONS = {
    "concept": CONCEPT,
    "question": QUESTION,
    "walkthrough": QUESTION,
    "troubleshooting": QUESTION,
}
# Left out when the page has nothing true to say; one that is there must still hold text.
OPTIONAL = {"concept": {"size", "flow"}}


# Cards that record "the docs do not say" and may still be cited.
NOT_STATED = {
    "iceberg--fast-forward-diverged-unstated",
    "postgres--watermark-late-commit-not-stated",
    "pyiceberg--snapshot-expiry-files",
    "pyiceberg--upsert-condition",
    "pyiceberg--upsert-snapshot-count",
}


MIN_WORDS = 6
# Never read as page text.
UNREAD = {"head", "nav", "script", "style", "template", "noscript", "pre", "code", "desc", "title"}
# Tags that end a run of text. Inline tags, and tspan inside an SVG text, do not.
_BREAK_TAGS = (
    "address article aside blockquote br button caption dd details div dl dt figcaption figure "
    "footer g h1 h2 h3 h4 h5 h6 header hr label li main nav ol option p pre section summary svg "
    "table tbody td text tfoot th thead tr ul"
)
BREAKS = set(_BREAK_TAGS.split())
_VOID_TAGS = "area base br col embed hr img input link meta source track wbr"
VOID = set(_VOID_TAGS.split())
BOTH = frozenset({"phone", "desk"})
# The repeat check covers the sampled widths only: every breakpoint collapses to phone or desk.
PHONE = {"sm:hidden", "md:hidden", "lg:hidden", "sd-board-stacked", "method-narrow"}
DESK = {"max-sm:hidden", "max-md:hidden", "max-lg:hidden", "sd-board-wide", "method-wide"}
# "hidden sm:block" and the like: gone on a phone, back on a wider screen.
_SHOWS = "inline-block|inline-flex|inline|block|flex|grid|table|contents"
SHOWN_WIDER = re.compile(rf"(sm|md|lg):({_SHOWS})")

View = tuple[int, frozenset[str]]  # (hidden block, widths); block 0 is the page as it opens


class _Text(HTMLParser):
    """The text a reader sees, as runs, grouped by what is on screen together."""

    def __init__(self) -> None:
        super().__init__()
        self.runs: list[tuple[View, int, str]] = []  # (view, table row or 0, text)
        self._stack: list[tuple[str, View | None]] = [("", (0, BOTH))]  # None is unread
        self._parts: list[str] = []
        self._views = 0
        self._rows = 0
        self._row = 0

    def _end_run(self) -> None:
        view = self._stack[-1][1]
        if view is not None and (text := " ".join("".join(self._parts).split())):
            self.runs.append((view, self._row, text))
        self._parts = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in BREAKS:
            self._end_run()
        if tag == "tr":
            self._rows += 1
            self._row = self._rows
        if tag in VOID:
            return
        names = dict(attrs)
        classes = set((names.get("class") or "").split())
        view = self._stack[-1][1]
        code = "data-sql" in names or "sd-board-code" in classes
        shut = tag == "dialog" and "open" not in names
        if tag in UNREAD or code or "sr-only" in classes:
            view = self._switch(None)
        elif view is not None:
            block, widths = view
            wider = "hidden" in classes and any(map(SHOWN_WIDER.fullmatch, classes))
            if shut or ("hidden" in classes and not wider) or {"hidden", "inert"} & names.keys():
                self._views += 1
                block = self._views
            if classes & PHONE:
                widths &= {"phone"}
            if wider or classes & DESK:
                widths &= {"desk"}
            if (block, widths) != view:
                view = self._switch((block, widths))
        self._stack.append((tag, view))

    def _switch(self, view: View | None) -> View | None:
        self._end_run()
        return view

    def handle_endtag(self, tag: str) -> None:
        if tag in BREAKS:
            self._end_run()
        if tag == "tr":
            self._row = 0
        for at in range(len(self._stack) - 1, 0, -1):
            if self._stack[at][0] == tag:
                if self._stack[at][1] != self._stack[at - 1][1]:
                    self._end_run()
                del self._stack[at:]
                break

    def handle_data(self, data: str) -> None:
        if self._stack[-1][1] is not None:
            self._parts.append(data)


def _repeats(runs: list[tuple[View, int, str]]) -> list[str]:
    """Each sentence of MIN_WORDS words or more that one view shows twice at one width."""
    seen: dict[tuple[int, str, str], int] = {}  # (hidden block, width, sentence): its table row
    found: dict[str, None] = {}
    for (block, widths), row, text in runs:
        for sentence in re.split(r"(?<=[.!?])\s+", text):
            if len(re.findall(r"[^\W_][\w'.,:/-]*", sentence)) < MIN_WORDS:
                continue
            for width in widths:
                key = (block, width, sentence.casefold())
                if key in seen and not (row and seen[key] == row):
                    found[sentence] = None
                seen[key] = row
    return list(found)


class _Built(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.sections: set[str] = set()
        self.questions = 0
        self.sizes = 0
        self.unrevealed = 0
        self.walkthrough_stage = False
        self.dive_links = 0
        self.stray_links = 0
        self.texted: set[str] = set()  # sections that hold some text
        self._open: list[tuple[str, str, int]] = []  # (section, tag, depth of that tag)
        self._practice = ""  # tag of the open practice section
        self._depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        names = dict(attrs)
        if "data-walkthrough-stage" in names and any(s == "walk" for s, _, _ in self._open):
            self.walkthrough_stage = True
        self._open = [(s, t, d + (t == tag)) for s, t, d in self._open]
        if section := names.get("data-section"):
            self.sections.add(section)
            self.sizes += section == "size"
            self._open.append((section, tag, 1))
        if not self._practice and names.get("data-section") == "practice":
            self._practice, self._depth = tag, 1
        elif tag == self._practice:
            self._depth += 1
        if tag == "a":
            href = names.get("href") or ""
            external = href.startswith(("http://", "https://"))
            if external and any(s == "sources" for s, _, _ in self._open):
                self.dive_links += 1
            elif external or href.startswith("#src-"):
                self.stray_links += 1
        if self._practice and "data-practice-question" in names:
            self.questions += 1
            self.unrevealed += "data-reveal" not in names

    def handle_data(self, data: str) -> None:
        if data.strip() and not self.cdata_elem:  # not inside script or style
            self.texted.update(section for section, _, _ in self._open)

    def handle_endtag(self, tag: str) -> None:
        self._open = [(s, t, d - (t == tag)) for s, t, d in self._open if t != tag or d > 1]
        if tag == self._practice:
            self._depth -= 1
            if not self._depth:
                self._practice = ""


def _built(path: Path, kind: str, made: bool) -> list[str]:
    if not path.is_file():
        return ["no built route"]
    page = _Built()
    html = path.read_text("utf-8")
    page.feed(html)
    optional = OPTIONAL.get(kind, set())
    if not made:
        optional = optional | {"made"}
    found = [f'no data-section="{s}"' for s in SECTIONS[kind] if s not in page.sections | optional]
    if kind == "concept" and not page.walkthrough_stage:
        found.append("walkthrough has no stage")
    if page.sizes > 1:
        found.append(f'{page.sizes} data-section="size", 1 allowed')
    if page.stray_links:
        found.append("a source link outside Deep dive")
    if page.dive_links > 10:
        found.append(f"{page.dive_links} links in Deep dive, 10 allowed")
    text = _Text()
    text.feed(html)
    text.close()
    # By its section or by its heading, so a page cannot write it back by hand.
    written = any(run == "How this was made" for *_, run in text.runs)
    if not made and (written or "made" in page.sections):
        found.append('"How this was made" on a page not in content/made-pages.txt')
    # A pipe table the MDX build did not parse reaches the reader as raw text.
    if any(re.search(r"\|\s*:?-{3,}:?\s*\|", run) for *_, run in text.runs):
        found.append("a markdown table was built as plain text (|---)")
    found += [f'repeated sentence: "{sentence}"' for sentence in _repeats(text.runs)]
    found += [
        f'data-section="{s}" is empty' for s in SECTIONS[kind] if s in page.sections - page.texted
    ]
    if page.questions < 3:
        found.append(f"{page.questions} practice questions, 3 needed")
    if page.unrevealed:
        found.append(f"{page.unrevealed} practice questions with no Reveal")
    return found


def _evidence(root: Path, entry: dict[str, Any]) -> list[str]:
    captured = entry["evidence"] == "captured"
    if captured and not entry["traces"]:
        return ["captured page with no trace"]
    found: list[str] = []
    for name in entry["traces"]:
        path = root / "site" / "src" / "generated" / "traces" / f"{name}.json"
        if not path.is_file():
            found.append(f"trace {name} is not in site/src/generated")
        elif ("captured" in json.loads(path.read_text("utf-8"))) != captured:
            found.append(
                f"trace {name} has no captured block"
                if captured
                else f"docs page, but trace {name} has a captured block"
            )
    return found


def _cited(root: Path, route: str, slug: str) -> set[str]:
    """Card ids named by the page's own text and by its architecture data."""
    content = root / "site" / "src" / "content"
    text, arch = (
        path.read_text("utf-8") if path.is_file() else ""
        for path in (content / route / f"{slug}.mdx", content / "arch" / f"{slug}.ts")
    )
    found = re.findall(r'<Cite\s+id="([^"]*)"', text)
    for listed in re.findall(r"cards:\s*\[([^\]]*)\]", arch):
        found += re.findall(r"""["']([^"']+)["']""", listed)
    return {card for ids in found for card in ids.split()}


def card_report(root: Path) -> str:
    """check_cards.py over its cache of live pages: one "<status> <tool>/<file>.md ..." per card."""
    command = [sys.executable, str(ROOT / "scripts" / "check_cards.py"), "--offline"]
    command += ["--sources", str(root / "content" / "sources")]
    done = subprocess.run(command, capture_output=True, encoding="utf-8", errors="replace")
    return done.stdout  # no report, no verified card


def _cards(root: Path) -> dict[str, bool]:
    """Every card id, and whether check_cards.py found its quote (or it is in NOT_STATED)."""
    report = card_report(root)
    passed = set(re.findall(r"^passed (\S+\.md) \(page read \d{4}-\d{2}-\d{2}\)", report, re.M))
    silent = set(re.findall(r"^no-quote (\S+\.md)", report, re.M))
    sources = root / "content" / "sources"
    cards: dict[str, bool] = {}
    for path in sources.glob("*/*.md"):
        if found := re.search(r"^id: *(\S+)", path.read_text("utf-8"), re.M):
            name = path.relative_to(sources).as_posix()
            cards[found[1]] = name in passed or (name in silent and found[1] in NOT_STATED)
    return cards


def check(root: Path, slug: str | None = None, final: bool = False) -> tuple[int, list[str]]:
    """The number of topics checked and one line per problem."""
    topics = curriculum(root)
    pages = {p["slug"]: p for p in registry(root)}
    if slug:
        chosen = [t for t in topics if t["slug"] == slug]
        if not chosen:
            return 0, [f"{slug}: not in content/curriculum.yaml"]
    else:
        chosen = topics if final else [t for t in topics if t["slug"] in pages]
    cards = _cards(root)
    listed = set((root / "content" / "made-pages.txt").read_text("utf-8").split())
    problems: list[str] = []
    for topic in chosen:
        name, entry = topic["slug"], pages.get(topic["slug"])
        found: list[str] = []
        if final and topic["status"] != "approved":
            found.append(f"status is {topic['status']}, not approved")
        route = "concepts" if topic["type"] == "concept" else "questions"
        built = root / "site" / "out" / route / name / "index.html"
        found += _built(built, topic["type"], name in listed)
        source = root / "site" / "src" / "content" / route / f"{name}.mdx"
        if built.is_file() and source.is_file() and source.stat().st_mtime > built.stat().st_mtime:
            found.append(f"built page is older than {source.name}")
        if entry:
            cited = _cited(root, route, name) - set(entry["cards"])
            for card in [*entry["cards"], *sorted(cited)]:
                if card not in cards:
                    found.append(f"no source card {card}")
                elif not cards[card]:
                    found.append(f"card {card} not verified by check_cards.py")
                elif card in NOT_STATED:
                    print(f"note: {name}: card {card} has no quote (the docs do not say)")
            found += _evidence(root, entry)
        else:
            found.append("no registry entry")
        problems += [f"{name}: {line}" for line in found]
    return len(chosen), problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slug", help="check one topic")
    parser.add_argument("--final", action="store_true", help="every curriculum row, approved")
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args(argv)
    try:
        count, problems = check(args.root, args.slug, args.final)
    except (OSError, ValueError, KeyError, BuildError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    for line in problems:
        print(line)
    print(f"check_site: {count} topics, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
