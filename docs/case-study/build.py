"""Build docs/case-study/case-study.html from index.md and the NN-*.md modules.

Run: uv run python docs/case-study/build.py [--out PATH] [--dir FOLDER]
Exit 1, naming the module, when a figure file or an in-page link target is missing.
"""

import argparse
import html
import re
import sys
from pathlib import Path

from markdown_it import MarkdownIt

HERE = Path(__file__).resolve().parent
MOD = re.compile(r"^\d\d-.*\.md$")

CSS = """
:root{--ground:#fff;--ink:#232327;--muted:#6b6b73;--edge:#a4a4ac;--lo:#e0e0e4;--divider:#e0e0e4;
--accent:#6D28D9;--accent-tint:#F1EEFC;--code:#f4f4f6;--s:4px}
@media (prefers-color-scheme:dark){:root{--ground:#0b0b0d;--ink:#f3f3f5;--muted:#8e8e97;\
--edge:#6f6f78;
--lo:#2b2b30;--divider:#1d1e24;--accent:#b3a6ff;--accent-tint:#1d1b2e;--code:#16161a}}
*{box-sizing:border-box}
body{margin:0;background:var(--ground);color:var(--ink);font:16px/1.6 'Bricolage Grotesque',\
system-ui,sans-serif}
code,pre{font-family:'DM Mono',ui-monospace,monospace;font-size:.875em}
.layout{display:grid;grid-template-columns:288px minmax(0,1fr);gap:48px;max-width:1280px;\
margin:0 auto;padding:0 24px}
nav.toc{position:sticky;top:0;align-self:start;max-height:100vh;overflow:auto;padding:24px 0;\
font-size:14px}
nav.toc summary{display:none}
nav.toc ul{list-style:none;margin:0;padding:0}
nav.toc li.mod{margin-top:16px;font-weight:600}
nav.toc li.sub{font-weight:400;padding-left:12px;margin-top:4px}
nav.toc a{color:var(--ink);text-decoration:none}
nav.toc a:hover{color:var(--accent);text-decoration:underline}
main{max-width:70ch;min-width:0;padding:24px 0 96px}
section.module{padding-bottom:48px;margin-bottom:48px;border-bottom:1px solid var(--divider)}
h1,h2,h3,h4{line-height:1.25;margin:32px 0 12px;scroll-margin-top:16px}
h1{font-size:2rem;margin-top:0}h2{font-size:1.4rem}h3{font-size:1.15rem}h4{font-size:1rem}
a{color:var(--accent)}
a:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
img{max-width:100%;height:auto;border:1px solid var(--lo)}
code{background:var(--code);padding:0 4px;overflow-wrap:anywhere}
pre{background:var(--code);padding:16px;overflow:auto;border:1px solid var(--lo)}
pre code{padding:0;background:none;overflow-wrap:normal}
blockquote{margin:16px 0;padding:4px 16px;border-left:3px solid var(--accent);\
background:var(--accent-tint)}
.tablewrap{overflow-x:auto;margin:16px 0;border:1px solid var(--lo)}
table{border-collapse:collapse;font-size:.9rem;min-width:100%}
th,td{padding:8px 12px;border-bottom:1px solid var(--lo);text-align:left;vertical-align:top}
th{background:var(--accent-tint)}
.path{font-family:'DM Mono',ui-monospace,monospace;font-size:.875em;overflow-wrap:anywhere}
@media (max-width:900px){
.layout{display:block;padding:0 16px}
nav.toc{position:static;max-height:none;padding:16px 0;border-bottom:1px solid var(--divider)}
nav.toc summary{display:block;cursor:pointer;font-weight:600}
}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
"""

FONTS = (
    "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;600"
    "&family=DM+Mono&display=swap"
)


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "section"


def order(folder: Path) -> list[Path]:
    present = {p.name: p for p in folder.glob("*.md") if MOD.match(p.name)}
    index = folder / "index.md"
    names: list[str] = []
    if index.exists():
        for m in re.finditer(r"\]\((\d\d-[^)#\s]*\.md)", index.read_text(encoding="utf-8")):
            if m.group(1) in present and m.group(1) not in names:
                names.append(m.group(1))
    names += sorted(n for n in present if n not in names)
    return ([index] if index.exists() else []) + [present[n] for n in names]


def make_md() -> MarkdownIt:
    md = MarkdownIt("commonmark", {"html": False}).enable("table")
    md.renderer.rules["table_open"] = lambda t, i, o, e: '<div class="tablewrap"><table>\n'
    md.renderer.rules["table_close"] = lambda t, i, o, e: "</table></div>\n"
    return md


def build(folder: Path, out: Path) -> int:
    mods = order(folder)
    stems = {p.stem for p in mods}
    errors: list[str] = []
    md = make_md()
    parsed = []  # (stem, title, tokens, ids)
    for p in mods:
        tokens = md.parse(p.read_text(encoding="utf-8"))
        ids: dict[str, str] = {}  # slug -> final id
        title = p.stem
        for i, t in enumerate(tokens):
            if t.type == "heading_open":
                text = tokens[i + 1].content
                s, n = slug(text), 2
                base = s
                while s in ids:
                    s, n = f"{base}-{n}", n + 1
                ids[s] = f"{p.stem}--{s}"
                t.attrSet("id", ids[s])
                t.meta = {"text": text, "slug": s}
                if t.tag == "h1" and title == p.stem:
                    title = text
        parsed.append((p.stem, title, tokens, ids))
    all_ids = {stem: ids for stem, _, _, ids in parsed}

    for stem, _, tokens, _ in parsed:
        for t in tokens:
            for c in t.children or []:
                if c.type == "image":
                    src = c.attrGet("src") or ""
                    if not re.match(r"[a-z]+:|/", src) and not (folder / src).exists():
                        errors.append(f"{stem}: figure not found: {src}")
                elif c.type == "link_open":
                    c.meta = {"ref": rewrite(c, stem, stems, all_ids, errors)}
    for _, _, tokens, _ in parsed:  # plain-path links: text plus the visible path, no anchor
        for t in tokens:
            kids, opened = t.children or [], None
            for c in kids:
                if c.type == "link_open" and c.meta.get("ref") == "path":
                    opened = (c, c.attrGet("href"))
                    c.tag, c.attrs = "span", {}
                elif c.type == "link_close" and opened:
                    c.type, c.tag = "html_inline", ""
                    c.content = f' <span class="path">({html.escape(opened[1])})</span></span>'
                    opened = None
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1

    toc, body = [], []
    for stem, title, tokens, _ in parsed:
        toc.append(f'<li class="mod"><a href="#{stem}">{html.escape(title)}</a></li>')
        for t in tokens:
            if t.type == "heading_open" and t.tag == "h2":
                anchor, text = t.attrGet("id"), html.escape(t.meta["text"])
                toc.append(f'<li class="sub"><a href="#{anchor}">{text}</a></li>')
        rendered = md.renderer.render(tokens, md.options, {})
        body.append(f'<section class="module" id="{stem}">\n{rendered}</section>')

    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">\
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Case study</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="{FONTS}">
<style>{CSS}</style></head><body><div class="layout">
<nav class="toc" aria-label="Contents"><details open><summary>Contents</summary><ul>
{chr(10).join(toc)}
</ul></details></nav>
<main>
{chr(10).join(body)}
</main></div>
<script>if(matchMedia('(max-width:900px)').matches){{\
document.querySelector('nav.toc details').open=false}}</script>
</body></html>
"""
    out.write_text(page, encoding="utf-8")
    print(f"wrote {out} ({len(parsed)} modules)")
    return 0


def rewrite(tok, stem, stems, all_ids, errors):
    """Rewrite one link in place. Returns 'path' when it should render as plain text."""
    href = tok.attrGet("href") or ""
    if re.match(r"[a-z][a-z0-9+.-]*:", href):
        return "ext"
    target, _, frag = href.partition("#")
    mod = Path(target).stem if target else stem
    if target and not (target.endswith(".md") and "/" not in target):
        return "path"  # file outside the module set, e.g. ../../site/src/x.ts
    if mod not in stems:
        errors.append(f"{stem}: link target module missing: {href}")
        return "bad"
    if frag:
        final = all_ids[mod].get(frag) or (frag if frag in all_ids[mod].values() else None)
        if not final:
            errors.append(f"{stem}: anchor not found: {href}")
            return "bad"
        tok.attrSet("href", f"#{final}")
    else:
        tok.attrSet("href", f"#{mod}")
    return "page"


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path, default=HERE)
    ap.add_argument("--out", type=Path)
    a = ap.parse_args()
    sys.exit(build(a.dir, a.out or a.dir / "case-study.html"))
