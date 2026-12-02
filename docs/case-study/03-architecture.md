# 03 Architecture

The site is a Next.js static export. The content around it is plain files: a curriculum, claim sheets, source
cards, captured engine output and one typed board file per topic. A Python script checks those files and copies
what pages need into the site. A fixed seven-step pipeline turns one curriculum row into one page.

Files named "(development repo)" are kept private and are not in this repository.

## Site architecture

![Build-time data flow into the static site](figures/readme-site.png)

In short:

- **Static export.** `site/next.config.ts` sets `output: "export"`. There is no server and no account. Any static host can serve `site/out/`.
- **One route per topic.** `site/src/app/concepts/<slug>/page.tsx` joins the MDX text (`site/src/content/concepts/<slug>.mdx`) with the topic's stage parts through `topicRoute` in `site/src/components/page/topic-page.tsx`.
- **Generated data.** `scripts/site_data.py` checks the registry, curriculum, architecture files and traces, then copies captures, estimates and source cards into `site/src/generated/` with a checksum manifest. Pages import that JSON at build time. The folder is not committed; run the script to make it.
- **Production build.** `npm run build` runs `site/scripts/build-production.mjs`. It builds a staged copy so a running dev server keeps its files, and it leaves out the `/kit/` component lab, a development-only route.

The sections below give the detail.

### Routes

| Route | Source | Count at commit `5fe498c0` |
|---|---|---|
| `/` | `site/src/app/page.tsx`, a topic list with a preview beside it | 1 |
| `/concepts/<slug>/` | `site/src/app/concepts/<slug>/page.tsx` | 91 |
| `/questions/<slug>/` | `site/src/app/questions/<slug>/page.tsx`, also used by troubleshooting topics | 21 |
| `/patterns/`, `/colophon/` | `site/src/app/patterns/page.tsx`, `site/src/app/colophon/page.tsx` | 2 |
| `/kit/...` | the component lab, development only | 20 pages, left out of the production build |

Counts come from `git ls-tree` over `site/src/app/` and a recursive listing of `page.tsx` files.

Each topic route is three imports and one call. The concept route for catalogs reads:

```tsx
import { topicRoute } from "@/components/page/topic-page";
import parts from "@/components/stages/catalogs";
import Text from "@/content/concepts/catalogs.mdx";

const { metadata, Page } = topicRoute("catalogs", Text, parts);
```

`topicRoute` (`site/src/components/page/topic-page.tsx`) joins the prose (MDX, Markdown with React components), the stage parts (simulator, boards,
data) and the registry entry for the slug. There is no dynamic `[slug]` route. A topic exists on the site only when
its folder exists, so the menu never lists a page that is not built.

### Templates

Two templates fix the section order. `scripts/check_site.py` holds them as lists and fails a page whose built HTML
misses a section.

- Concept: `head need walk flow size checks prod practice sources` (`CONCEPT`, `scripts/check_site.py:35`).
- Question: `prompt req size arch model transform quality observe resilience scale practice sources`
  (`QUESTION`, `scripts/check_site.py:36`).

The MDX marks each section with `<section data-section="...">` (`site/src/content/concepts/catalogs.mdx`). A `made`
section ("How this was made") was kept on 38 older pages until 2026-12-01; `scripts/check_site.py` now refuses it on
every page (b1036b1d).

### Components

| Folder under `site/src/components/` | What it holds |
|---|---|
| `boards/` | Static board, board deck and the static or interactive view switch |
| `preview/` | Home topic list, hover preview, production board and its layout |
| `proto/` | Components ported from the owner's prototypes: architecture diagram, Iceberg block (iso, eye-level and flat views), Delta block, thread connectors, table cards, controls, read-outs, flow stage |
| `stages/<slug>/` | One folder per topic: `stage.tsx`, `boards.tsx`, `data.tsx`, `scenes.ts`, `rules.ts`, `index.tsx` |
| `page/` | Page furniture: topic page, citation chip, sources list, code cards, reveal, estimate tables |
| `schema/`, `query-lab/` | Schema explorer with an A-star edge router; an SQL query lab |
| `icons/` | Official logos (`icons/marks/`) and the colour role icons for generic parts |
| `charts/` | Charts from the Bklit registry |

Board data lives in `site/src/content/arch/`, one TypeScript file per topic (115 files at commit `5fe498c0`). A file lists tiers, nodes
with an icon and grid position, and edges marked `data` or `control`. `site/tests/unit/arch-rules.test.ts` rejects a
store-to-store edge and a node with no edge.

Design tokens are in `site/src/styles/tokens.css`, the only file allowed raw colour values. `npm run lint:tokens`
enforces that (`site/scripts/lint-tokens.mjs`).

### Generated data

`scripts/site_data.py` is the only bridge from `content/` and `data/` into the site. It:

- loads `content/curriculum.yaml` and every `content/registry/<slug>.yaml`, and rejects unknown fields and values;
- validates every architecture and stage file against `schema/architecture.schema.json` through
  `src/sdde/arch/validate.py`;
- copies traces, captures, estimates and the source cards into `site/src/generated/`;
- writes `manifest.json` with a SHA-256 per file and removes stale files.

`site/src/generated/` is not committed (`site/.gitignore`). Pages import its JSON at build time, for example
`site/src/components/stages/idempotent-hourly-orders-load/boards.tsx` imports `@/generated/estimate/orders.json`.

This follows masterplan decision A-5 (development repo): copy captures into the site with a checksum manifest. The
alternative, importing `../data` directly, would make the build depend on paths outside `site/`.

### Build and output folders

- `site/next.config.ts` sets `output: "export"`, `trailingSlash: true` and unoptimised images. The output is plain
  HTML, CSS and JS.
- `npm run build` runs `site/scripts/build-production.mjs`. It copies `src/`, `public/`, `mdx/` and the config files
  into `site/.production-build-<pid>-*`, leaves out `src/app/kit/` unless `INCLUDE_LAB=1`, runs `next build` there,
  and copies the export to `site/out/`. A running dev server keeps its own `.next/`. If the build writes no
  `index.html`, the old output is kept.
- `site/scripts/flatten-segments.mjs` renames prefetch files that Next writes into folders on Windows, so any
  static host serves them.
- `NEXT_DIST_DIR` gives each parallel dev server its own build folder (`.next-w1` to `.next-w3`, ports 4311 to
  4313). Three page builders ran side by side this way.
- The item 10 gate build generated 118 static pages (`results/item10/gate/build.txt`, development repo).

## Content architecture

| File | Role | Count |
|---|---|---|
| `content/curriculum.yaml` | Every topic: id, slug, track, type, promise, evidence (`docs`, `cap`, `cap?`), status | 112 topics, 9 sections |
| `content/claims/<id>.md` | Claim sheet: claims table, cards table, worked example, words used, capture plan, practice | 104 |
| `content/sources/<tool>/<slug>.md` | Source card: claim, official URL, doc version, fetch date, verbatim quote | 2,582, 24 tool folders |
| `content/registry/<slug>.yaml` | Page metadata: title, summary, tool accent, traces, cards in citation order | 112 |
| `site/src/content/arch/<slug>.ts` | Board data | 115 |

Counts measured with `git ls-tree -r` at commit `5fe498c0` and PyYAML over `git show 5fe498c0:content/curriculum.yaml`.

A card id is `<tool>--<slug>`, for example `iceberg--audit-branch-ref-expiry`. Its front matter carries the quote
that `scripts/check_cards.py` looks for on the live page.

## The pipeline as run

![Content pipeline, one batch](figures/readme-pipeline.png)

Topics are built in batches of three. Each step runs once per batch. The rules live in `playbook/pipeline.md` (development repo).

1. **Claim sheet.** Every claim on the page is written down first with the official doc that backs it, a captured run, or written arithmetic (`content/claims/<id>.md`). Each source is a card with the URL, the doc version and a verbatim quote (`content/sources/<tool>/<slug>.md`). `scripts/check_cards.py` fetches each page and fails a card whose quote is not on it.
2. **Sheet check.** A reviewer reads the claims against the live docs and lists what must change.
3. **Capture.** Where a concept needs real output, a committed script runs the engine and saves the result under `data/<case>/captured/` (`scripts/capture_*.py`, `src/sdde/capture/`). Whole architectures are never run; they are explained from the docs.
4. **Page build.** The MDX page (Markdown with React components), its stage, its boards and its tests.
5. **One review round.** Three reviewers at once: facts, code and tests, design and reader.
6. **One fix pass.** A fresh agent fixes every must-fix item and reruns only the checks its edits touch.
7. **Gate.** `scripts/gate.ps1` (or `scripts/gate.sh`) builds the site and runs vitest, lint, typecheck, `check_site.py`, the tool tests and the Playwright layout specs. It exits 1 on any failure. A passing gate leads to a commit and an export of that commit to the public repository (`scripts/publish/export.py`, development repo).

The table below names who ran each step and when it counts as done. Models are as run in batches 4 to 37.

| Step | Role and model | Writes | Done when |
|---|---|---|---|
| 1. Claim sheets | docs researcher, Claude Sonnet | `content/claims/<id>.md`, new cards in `content/sources/` | every claim has a card, a capture path or written arithmetic; `scripts/check_cards.py` exits 0 |
| 2. Sheet check | reviewer, Claude Opus | `results/<batch>/claims-check.md` (development repo) | every claim has a verdict; every must-fix names the claim and the replacement text |
| 3. Captures | data smith, Claude Sonnet | `scripts/capture_<id>.py`, `sql/`, `src/sdde/`, `data/<case>/`, tests | the capture reruns to the same output; tests seen RED then GREEN; one mutation fails a test; Docker stopped. Skipped for evidence `docs` |
| 4. Pages | UI builder, Claude Sonnet, one per page, three in parallel | MDX page, stage, boards, arch file, registry entry, shots at 1440 and 390 | the role's self-check list, one line each |
| 5. One review round | three seats on Claude Fable, one Opus skeptic per seat | review files for facts, code and tests, design | verdict format; every must-fix has file:line and a fix |
| 6. One fix pass | fixer, Claude Sonnet, a fresh agent per page | the edits and one line per item | reruns only the checks its edits touch; no second review |
| 7. Gate and close | lead and a Haiku scribe | gate output, `tests/CATALOG.md` rows | `scripts/gate.ps1` exits 0; commit when the owner says so |

Models changed during the build. GPT and Gemini models also reviewed and tested until the morning of 2026-11-29. At
10:54 that day the owner set "Opus reviews and checks; no GPT or Gemini", and later moved the review seats to Fable
(`.claude/rules/pstack-models.md`, `playbook/routing.md`, development repo). On the evening of 2026-11-30, after batch
37, the owner set the current rule: builds on Opus medium or Sonnet high by task, every review, skeptic, check and
test on Sonnet medium or Haiku high, Fable only at the final gate (88cbfe17). The open-issues work of 2026-12-01 ran
under that rule; see [11-agents-and-models.md](11-agents-and-models.md).

## Alternatives that lost

| Decision | Chosen | Lost, and why | Source (development repo) |
|---|---|---|---|
| Framework | Next.js static export with Tailwind 4 and shadcn registries | Astro with islands: lighter pages, but the registries the owner chose target Next.js. DuckDB-WASM in the browser: live queries, but no PyIceberg writer and the result would not be the committed capture | masterplan F-5 |
| Simulator | one generic trace player over a typed trace | one bespoke timeline per component, as in the prototypes: cannot be tested against captures | masterplan F-3, F-4 |
| Data | one shared `orders` dataset for the first concept and question | a dataset per page: simpler, but the link from design to mechanism is lost | masterplan F-1 |
| Captures | committed once, tested by invariants | byte-identical reruns: impossible while snapshot ids and file UUIDs are random | masterplan A-4 |
| First build | a component lab of 29 parts, each approved alone | the owner stopped it on day one: a readable concept and question come first | `ledger/lessons.md` 2026-11-25 |
| Diagrams | the site's own board components with official logos | the `stack-diagram` skill's static pictures, replaced 2026-11-28 | `CLAUDE.md`, `taste/taste.md` D-15 |
| Engines on pages | Spark | DuckDB, replaced on pages 2026-11-26 (commit `a9d57adf`) | git log |
| CDC wording | a generic log capture service | Debezium named on older boards, replaced 2026-11-27 (commit `bf89ced4`) | git log |
| Review | one round, three seats, then one fix pass | repeated fix and re-review loops while 101 topics waited | `ledger/lessons.md` 2026-11-27 |
| Lanes | one serial lane, at most 2 heavy workers | three parallel lanes on a 16 GB machine left 1.4 GB free and workers crashed | `ledger/lessons.md` 2026-11-29 |
