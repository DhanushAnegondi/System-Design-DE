# System Design for Data Engineers

A static website that teaches data-engineering system design by showing the mechanism. Each topic is a page with
an interactive architecture board, a step-by-step simulator and practice questions.

It serves two readers. A beginner gets one problem, one picture and one step at a time, with every term defined on
first use. An interview candidate gets the production board, the sizing arithmetic, the failure cases and practice
questions with hidden answers.

![A 30-second tour: the topic list, one Iceberg commit stepped through, an architecture board with hover cards, a load replayed step by step, practice answers and the dark theme](docs/case-study/figures/demo.gif)

The site is not hosted yet. Build it and open it locally (see [Run it locally](#run-it-locally)).

## What the site looks like

The clip above and the screenshots below come from a production build of this repository. Two scripts make them,
so they can be re-made: serve `site/out/`, then run `node docs/case-study/demo.mjs http://localhost:4311` for the
clip (it needs ffmpeg) and `node docs/case-study/shots.mjs http://localhost:4311` for the screenshots.

**Home.** The 112 topics, grouped by track, and the Start button.

![Home page with the topic list and the Start button](docs/case-study/figures/proof-home-1440.png)

**A concept page.** The Iceberg commit page at step 6 of 13: the table block, the snapshot table, and "what just
happened" for that step. The dark theme is shown when your browser prefers dark.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/case-study/figures/proof-concept-top-1440-dark.png">
  <img alt="Iceberg commit concept page at step 6 of 13, showing the table block, the snapshot table and the what just happened panel" src="docs/case-study/figures/proof-concept-top-1440.png">
</picture>

**An architecture board.** The interactive board of the hourly orders load question, with official product logos.
The hovered node shows its inspect card.

![Interactive architecture board with a hovered node and its inspect card](docs/case-study/figures/proof-board-1440.png)

**A simulator.** The step-by-step stage at step 6 of 14, replaying a captured load.

![Step-by-step simulator at step 6 of 14 replaying a captured load](docs/case-study/figures/proof-stage-1440.png)

**Practice.** A practice question with its answer opened.

![Practice question with its answer opened](docs/case-study/figures/proof-practice-1440.png)

**On a phone.** The hourly orders load question at 390 pixels wide.

<img alt="Question page on a phone, 390 pixels wide" src="docs/case-study/figures/proof-question-top-390.png" width="300">

## What is in it

`content/curriculum.yaml` lists 112 topics in 9 tracks.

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

By type there are 91 concepts, 17 questions and 4 troubleshooting topics. Every topic has a page: the repository
holds 91 concept routes and 21 question routes (the troubleshooting topics use the question route).

## What a page gives the reader

- **Architecture boards.** A static board and an interactive view of the same system, with official product logos.
  Hover or focus a node to see what it does.
- **Simulators.** A stage replays a run step by step, with play, pause and step controls. The URL keeps the step,
  so a reload or a shared link opens the same moment.
- **Real rows.** Tables on the stage show the rows and files each step wrote.
- **Sizing.** Question pages work the numbers from stated assumptions, such as rows per hour and storage per day.
- **Practice.** Each page ends with 3 to 5 questions. Answers stay hidden until the reader opens them.
- **Sources.** A closed "Deep dive" list of official documentation links for the topic.

## Why the content can be trusted

- Claims about a tool come from its official documentation (two Kafka cards cite the project's source code). Each source is a card with the URL, the doc
  version and a verbatim quote (`content/sources/`). `scripts/check_cards.py` fails a card whose quote is no longer
  on the page.
- Claims are written down before the page, in claim sheets that name the source, run or arithmetic behind each one
  (`content/claims/`).
- Rows and numbers on screen come from committed scripts: seeded generators, real runs of Postgres, Kafka,
  PyIceberg, delta-rs, DuckDB or Spark, and arithmetic over stated assumptions.
- Rows that did not come from a run carry a "simulated" label on screen.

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

## Tests and checks

```bash
uv run pytest                          # Python tests; PG=1 adds the ones that need Postgres in Docker
cd site
npm test                               # vitest unit and component tests
npm run lint
npm run typecheck
npx playwright install chromium
npm run test:e2e                       # Playwright layout and behaviour specs
cd ..
uv run python scripts/check_site.py    # page rules over the built site/out/
```

Python tests that rerun an engine in Docker are skipped when the Docker engine cannot be reached;
`uv run pytest -rs` names them. The `Makefile` wraps the same commands (`make setup`, `make test`,
`make site-data`).

## How it was built

How the site was built, and the design choices behind it, is in the [case study](docs/case-study/index.md).
All modules are also on one page: [case-study.html](docs/case-study/case-study.html).

## Repository layout

| Path | What it holds |
|---|---|
| `site/` | The Next.js site: routes, page text, components and tests |
| `content/` | `curriculum.yaml`, claim sheets in `claims/`, source cards in `sources/` |
| `data/` | Seeded datasets, captured engine output and derived numbers, one folder per case |
| `scripts/` | Generators, capture scripts, `site_data.py` and the checks |
| `src/sdde/` | The Python package behind the scripts |
| `sql/` | SQL run by the captures and shown on pages |
| `tests/` | Python tests |
| `docs/case-study/` | How the site was built |

## License

See [LICENSE](LICENSE).
