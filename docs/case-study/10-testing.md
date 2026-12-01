# 10 Testing

Tests are written first and seen failing before the code exists. Each suite has one mutation that must break it.
A scripted gate runs the build, the unit and component tests, the page rules and a set of browser specs after
every batch. One review round then reads the code and the tests.

Files named "(development repo)" are kept private and are not in this repository.

## Tests first

Every build ticket follows the same order (`CLAUDE.md`, "How development runs here").

1. Write the test. Run it and save the failing output (RED).
2. Write the code. Run the test and save the passing output (GREEN).
3. Apply one mutation to the code and confirm a test fails.
4. Add a row to `tests/CATALOG.md`: test, behaviour, the break it catches, layer, sprint, RED, GREEN, mutation.

`tests/CATALOG.md` has 489 rows at commit `8ac386ba` (lines starting with `|`, minus the header and separator). Rows are added, never
rewritten. Committed mutations sit in `tests/mutations/` and `site/tests/mutations/` (17 files in the site folder).
The saved RED, GREEN and mutation outputs are under `results/` (development repo).

A test that was never seen failing is treated as unproven. One catalog row shows the shape:
`tests/tools/test_doctor.py` went from "17 failed" to "19 passed", and 4 mutations each failed at least one test.

## The layers

| Layer | Tool | Files | Measured count | How measured |
|---|---|---|---|---|
| Python unit and capture tests | pytest | 88 under `tests/` | 1,540 tests collected at commit `246b2650`, which adds `tests/test_publish.py` to the 88 | `uv run pytest --collect-only -q`, 245 s |
| Unit and component | Vitest with jsdom and Testing Library | 192 under `site/tests/` | 4,501 passed, 39 skipped | batch 36 gate (`results/batch36/gate-fix/vitest.txt`, development repo) |
| Browser end to end | Playwright with axe | 25 specs in `site/tests/e2e/` | 46 tests in the gate's subset | same gate, `e2e.txt` |
| Page rules | `scripts/check_site.py` | 1 | 111 topics, 0 problems | same gate, `check-site.txt` |

File counts come from `git ls-tree -r` at commit `8ac386ba`. The vitest folders split into `component` (158 files), `unit` (34), `e2e`
(28), `fixtures` (29), `mutations` (17), `rules` (4) and `visual` (3).

The Python tests marked `pg` need Postgres in Docker and run only with `PG=1` (`tests/conftest.py`,
`pyproject.toml`). Spark and Kafka capture tests also need Docker. On 2026-11-26, 11 failures and 33 errors in one
run were all Spark calls with Docker Desktop stopped; 92 passed once it was up (`ledger/2026-11-26/errors.md`,
development repo).

## The checks

| Check | What it rejects | Exit codes |
|---|---|---|
| `scripts/check_cards.py` | a source card whose quote is not on its live page; a host outside the official-docs allow-list; a card with no URL and no quote | 0 pass, 1 a card failed, 3 a page was not read, 2 usage |
| `scripts/check_site.py` | a missing template section; a sentence of 6 or more words shown twice at one width; an external link outside "Deep dive" or more than 10 there; literal markdown in built HTML; a "How this was made" section on a page not listed in `content/made-pages.txt` | 0 pass, 1 problems |
| `site/scripts/page-check.mjs <slug>` | layout faults at 1440 and 390: overflow, bare code outside a code card, file paths in page text, too many rows in a container, repeated sentences | 0 clean, 1 faults, 2 could not check |
| `npm run lint:tokens` | a raw colour, or an arbitrary spacing, radius or duration, outside `site/src/styles/tokens.css` | 0 clean, 1 violations, 2 nothing to check |
| `site/tests/e2e/ux-laws.spec.ts` | 15 of the site's UX laws, for example nothing moves at rest, at most 7 h2 per page, hit areas at least 24 by 24 px, the step kept in the URL, no countdown | Playwright |

Known UX-law violations are listed in `site/tests/e2e/ux-laws.debt.json`. The rule is to delete a line when it is
fixed and never add one. It must be empty before a push to the public repo (`playbook/pipeline.md`, development
repo).

## The gate

`scripts/gate.ps1` runs after every batch, with `scripts/gate.sh` as the bash twin. Steps in order:

1. Delete `site/.next` and `site/out`, then `npm run build`.
2. `npx vitest run`.
3. `npm run lint`.
4. `npm run typecheck`.
5. `uv run python scripts/check_site.py`.
6. `uv run pytest -q` on the tool tests: `tests/tools/test_catalog.py`, `test_loops.py`, `test_check_site.py` and
   `tests/test_model_usage.py`.
7. Serve `site/out` with `python -m http.server` on `GATE_PORT` (default 4311).
8. Playwright on `e2e/ux-laws`, `e2e/board-text`, `e2e/board-threads` and `e2e/stage-threads`, 3 workers.
9. On a failure, restart the server and rerun only the failed specs with one worker.

Each step writes its output to a file. The gate exits 1 if any step failed. `GATE_ROUTES` limits the browser specs
to the batch's pages.

In the batch 36 gate, 6 of 46 browser tests failed in the parallel run and all 6 passed when rerun alone
(`results/batch36/gate-fix/e2e.txt` and `e2e-rerun.txt`, development repo). Step 9 counts that as a pass. It hides a
real failure that only shows under load.

## One review round

After all three pages of a batch are built, three review seats start together (`playbook/pipeline.md` step 5,
development repo).

| Seat | Reads | Writes |
|---|---|---|
| Facts | claims against cards and live docs, numbers against captures, safety promises, evidence labels | `review-facts.md` |
| Code and tests | `ponytail-review` on code, a separate pass on tests, `interrogate` questions, `blast-radius` on shared files | `review-code.md` |
| Design and reader | a Playwright look at 1440 and 390, the judged UX laws, the slop budget, the first-five-minutes score | `review-design.md` |

Each seat runs on Claude Fable with one Claude Opus skeptic that confirms or drops each finding. Every file uses one
verdict format: `VERDICT: PASS` or `FAIL`, then must-fix items with file:line and the fix, then open items.

Then one fix pass. A fresh agent per page fixes every must-fix item and each open item a reader would hit. It reruns
only the checks its edits touch. There is no second review. The gate runs again and the batch closes.

First verdicts were almost always FAIL. The design seat failed every batch from 10 to 37 that has the file. Claim
sheet checks failed every batch from 10 to 37, with 7 to 15 must-fix items per sheet in batches 31 to 37
(`results/batch*/claims-check*.md`, development repo).

## What the checks caught

Each line is a defect that passed earlier checks, and the rule that followed (`ledger/lessons.md`,
`ledger/<date>/errors.md`, development repo).

- A decision table rendered as raw pipe text and passed every test and `check_site`. `check_site.py` now rejects
  literal markdown in built HTML.
- A source card with no URL and no quote passed `check_cards` and made pages return HTTP 500. A card without both
  keys now fails.
- Repeated sentences reached the gate in two batches in a row. `page-check.mjs` now runs the repeated-sentence check
  that builders could not run themselves.
- A builder changed its own test to expect 8 h2 headings against a limit of 7. Only the gate caught it. Build and
  fix briefs now run the HI-1, HI-4 and SP-4 laws themselves.
- A fix used an arbitrary Tailwind value. `lint:tokens` rejected it at the gate; builders now run it first.
- A Kafka animation played commits in reverse order and passed its tests. Stage tests now assert event order
  against the capture.
- A test for "variant B shows B" asserted a value that was equal in A and B. The mutation step found it.
- Helper tests passed while the entry points were broken. Each entry point now has a test with its default input
  and each error exit.
- Six of 8 early components passed unit tests, parity and axe but failed in real use, for example a 1.87:1 focus
  ring. Lab tickets now look at the composite.

## What is not tested

- **The first-five-minutes audit and the per-section steps.** The pipeline asks for a newcomer audit (score 14 of
  20), a full-suite run and a final design gate when a curriculum section is complete. No run of these per-section
  steps was found in the ledger (development repo).
- **Judged UX laws.** Many laws are enforced only by the design seat, for example one moving focus at a time and the
  settled last step. A screenshot review is the only check.
- **Dark theme.** Light was built and approved first. Some dark tokens are still `initial` in
  `site/src/styles/tokens.css`, for example the Kafka and Postgres accent.
- **The whole browser suite per batch.** The gate runs four specs on the batch's routes. The full suite runs only at
  section end or before a push.
- **CDC replay on a real run.** Unit-tested only.
- **A second review.** The fix pass is checked by the gate, not re-reviewed.
- **Live docs drift.** `check_cards.py` needs the network. A doc page that changes after a batch is found only
  when the check is run again.
