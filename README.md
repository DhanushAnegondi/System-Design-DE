# System Design for Data Engineers

A static website that teaches data-engineering system design by showing the mechanism. Each topic is a page with
an interactive architecture board, a step-by-step simulator and practice questions. Every technical claim comes
from official documentation. Every row and number on screen comes from a committed script.

It serves two readers. A beginner gets one problem, one picture and one step at a time, with every term defined on
first use. An experienced candidate gets the production board, the sizing arithmetic, the failure cases and timed
interview questions.

The story of how it was built, with the decisions that lost, is in the [case study](docs/case-study/index.md).

The site is not hosted yet. Build it and open it locally (see [Run it locally](#run-it-locally)).

## What a page looks like

![Top of a concept page at 1440 pixels wide](docs/case-study/figures/08-concept-page-top-1440.png)

There are two page templates. `scripts/check_site.py` fails the build check when a page leaves out a section.

| Template | Sections, in order | Example |
|---|---|---|
| Concept (how one thing works inside) | head, need (the problem), walk (the stage), flow (the mechanism with real rows), size, checks you can run, prod (production board), practice, sources | `site/src/content/concepts/iceberg-one-commit.mdx` |
| Question (an interview problem worked end to end) | prompt, requirements, size, architecture, model, transform, quality, observe, resilience, scale, practice, sources | `site/src/content/questions/idempotent-hourly-orders-load.mdx` |

Troubleshooting topics use the question route and template.

The parts a reader meets on a page:

- **Architecture boards.** A static board and an interactive view of the same system, drawn by the site's own board
  components with official product logos (`site/src/components/boards/`, `site/src/components/preview/production-board.tsx`).
  Hover or focus a node to inspect it. The board data is one typed file per topic in `site/src/content/arch/`.
- **Simulators and step walks.** A stage replays a run step by step, with play, pause, step and a URL that keeps
  the step on reload (`site/src/components/stages/<slug>/`, `site/src/player/machine.ts`). Iceberg and Delta tables
  have their own block views (`site/src/components/proto/iceberg/`, `site/src/components/proto/delta/`).
- **Practice.** Each page ends with 3 to 5 questions. Answers stay hidden until the reader opens them.
- **Sources.** A closed "Deep dive" list of at most 10 official links. Body text carries no links.

## Curriculum

`content/curriculum.yaml` lists 112 topics in 9 tracks. Counts measured by loading the file with PyYAML.

| Track | Topics |
|---|---|
| Foundations and storage | 13 |
| Ingestion and batch | 10 |
| Data modeling | 10 |
| Streaming | 10 |
| Quality, reliability, and incidents | 13 |
| Platform and architectures | 13 |
| Interview method | 3 |
| Integrated questions and company walkthroughs | 9 |
| Design patterns | 31 |

By type there are 91 concepts, 17 questions and 4 troubleshooting topics. At development commit `8ac386ba` (batch 36)
the site has 91 concept routes and 20 question routes (`git ls-tree` over `site/src/app/concepts/` and
`site/src/app/questions/`). The remaining question is in progress.

## How the content is made

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/case-study/figures/readme-pipeline-dark.png">
  <img alt="Content pipeline. A curriculum row enters a batch of three topics: claim sheet, sheet check, capture, page build, one review round, one fix pass, gate. A passing gate leads to a commit and an export to this repository." src="docs/case-study/figures/readme-pipeline.png" width="560">
</picture>

Topics are built in batches of three. Each step runs once per batch.

1. **Claim sheet.** Every claim on the page is written down first with the official doc that backs it, a captured
   run, or written arithmetic (`content/claims/<id>.md`). Each source is a card with the URL, the doc version and a
   verbatim quote (`content/sources/<tool>/<slug>.md`). `scripts/check_cards.py` fetches each page and fails a card
   whose quote is not on it.
2. **Sheet check.** A reviewer reads the claims against the live docs and lists what must change.
3. **Capture.** Where a concept needs real output, a committed script runs the engine and saves the result under
   `data/<case>/captured/` (`scripts/capture_*.py`, `src/sdde/capture/`). Whole architectures are never run; they are
   explained from the docs.
4. **Page build.** The MDX page (Markdown with React components), its stage, its boards and its tests.
5. **One review round.** Three reviewers at once: facts, code and tests, design and reader.
6. **One fix pass.** A fresh agent fixes every must-fix item and reruns only the checks its edits touch.
7. **Gate.** `scripts/gate.ps1` (or `scripts/gate.sh`) builds the site and runs vitest, lint, typecheck,
   `check_site.py`, the tool tests and the Playwright layout specs. It exits 1 on any failure.

The work was done by AI agents under the owner's direction. The case study describes the roles, models and
reviews.

## Site architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/case-study/figures/readme-site-dark.png">
  <img alt="Build-time data flow. Committed inputs (curriculum, registry, source cards, captured data, schemas) go through scripts/site_data.py into site/src/generated. The Next.js build reads the MDX pages, components and generated JSON and writes a static export to site/out." src="docs/case-study/figures/readme-site.png" width="760">
</picture>

- **Next.js static export.** `site/next.config.ts` sets `output: "export"`. There is no server and no account. Any
  static host can serve `site/out/`.
- **One route per topic.** `site/src/app/concepts/<slug>/page.tsx` joins the MDX text
  (`site/src/content/concepts/<slug>.mdx`) with the topic's stage parts through `topicRoute` in
  `site/src/components/page/topic-page.tsx`.
- **Generated data.** `scripts/site_data.py` checks the registry, curriculum, architecture files and traces, then
  copies captures, estimates and source cards into `site/src/generated/` with a checksum manifest. Pages import
  that JSON at build time. The folder is not committed; run the script to make it.
- **Production build.** `npm run build` runs `site/scripts/build-production.mjs`. It builds a staged copy so a
  running dev server keeps its files, and it leaves out the `/kit/` component lab, which is a development-only route.

## How the data on screen is produced

- **Seeded data.** `scripts/generate_orders.py` writes the `orders` dataset from a fixed seed in
  `data/orders/assumptions.yaml`: 300 orders, 40 customers, 24 products and 857 order changes (line counts of the
  CSV files in `data/orders/generated/`). A manifest holds each file's SHA-256.
- **Real engine runs.** Capture scripts run Postgres, Kafka, PyIceberg, delta-rs, DuckDB or Spark and save what the
  engine wrote. Engine versions are pinned in `docker-compose.yml` and `pyproject.toml`. A trace of a run follows
  `schema/trace.schema.json` and records the engine name and version.
- **Arithmetic from stated assumptions.** Sizing numbers come from `scripts/estimate.py` over the inputs in
  `data/<case>/assumptions.yaml`. Each result keeps its formula and inputs.
- **Labels.** Rows that did not come from a run carry a "simulated" label on screen
  (`site/src/components/proto/readouts/simulated.tsx`).

The [data module](docs/case-study/09-data.md) traces one example of each kind from script to screen.

## Run it locally

Prerequisites: Node.js with npm (developed on Node 24.16 and npm 11.13), and
[uv](https://docs.astral.sh/uv/) (developed on 0.12.5). uv installs Python 3.11, which `pyproject.toml` requires.
Docker is needed only to rerun the captures that use Postgres, Kafka or Spark.

```bash
git clone https://github.com/DhanushAnegondi/System-Design-DE
cd System-Design-DE
uv sync
uv run python scripts/site_data.py   # writes site/src/generated/, which is not committed
cd site
npm ci
npm run build                        # static site in site/out/
```

Or, instead of `npm run build`, run `npm run dev` for a dev server on http://localhost:4310. After a build,
`npm run preview` serves `site/out/` on http://localhost:4311.

Tests and checks:

```bash
uv run pytest                          # Python tests; PG=1 adds the ones that need Postgres in Docker
cd site
npm test                               # vitest unit and component tests
npm run lint
npm run typecheck
npm run lint:tokens                    # no raw colour or spacing outside the token file
npx playwright install chromium
npm run test:e2e                       # Playwright; starts next dev on port 4310 if nothing listens
cd ..
uv run python scripts/check_site.py    # page rules over the built site/out/
uv run python scripts/check_cards.py   # every source quote is still on its page (needs network)
```

`node scripts/page-check.mjs <slug>` (from `site/`, with `PORT` set to a running server) opens one page at 1440 and
390 pixels wide and prints one line per layout fault.

Rerun a capture (Docker running; each script starts and removes its containers):

```bash
uv run python scripts/capture_pg.py
uv run python scripts/capture_iceberg.py
uv run python scripts/capture_kafka.py
uv run python scripts/capture_cdc.py
uv run python scripts/capture_delta.py   # no Docker
```

The `Makefile` wraps the same commands (`make setup`, `make test`, `make site-data`, `make capture-kafka`, and so on).

## Repository layout

| Path | What it holds |
|---|---|
| `site/` | The Next.js site: routes in `src/app/`, MDX and board data in `src/content/`, components in `src/components/`, tests in `tests/` |
| `content/` | `curriculum.yaml`, claim sheets in `claims/`, source cards in `sources/`, page metadata in `registry/` |
| `data/` | Seeded datasets, captured engine output and derived numbers, one folder per case |
| `scripts/` | Generators, capture scripts, `site_data.py`, the checks and the gate |
| `src/sdde/` | The Python package behind the scripts: captures, trace builder, data generators |
| `sql/` | SQL run by the captures and shown on pages, by stage |
| `schema/` | JSON schemas for traces and architecture files |
| `tests/` | Python tests and `CATALOG.md`, one row per test with its RED, GREEN and mutation evidence |
| `docs/case-study/` | How the site was built |
| `docker-compose.yml` | Postgres 19, Apache Kafka 4.4.0 and Debezium Connect 3.7.0 for captures |

## License

See [LICENSE](LICENSE).
