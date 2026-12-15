# 12 Open items

This module lists what is still open on 2026-12-01, at commit `5fe498c0`, and where each item is tracked. Nothing here is fixed by writing it down.
The open-issues list in `ledger/lanes.md` ("Lane F open list") had nine items. Items 1, 2, 3, 4, 7 and 9 are done, and so is item 10, the owner's four calls after item 9 ([02-timeline.md](02-timeline.md)). Items 5, 6 and 8 were deferred by the owner on 2026-11-30.
Each numbered item below stands alone: a title, why it matters to a reader of the site, and where it is tracked.

## Work in progress

| Item | State | Where |
|---|---|---|
| First public push | Every commit since 14e4bf8e was exported to the publish clone without a push, with 0 privacy hits each time. The owner held the push until the UX-law debt was empty (done in f51848b3), then said the first push goes as a pull request into the main branch, and issues are opened from this list | `ledger/state/2026-11-30-laneP-2.md`; `scripts/publish/export.py` |

## Open items

### 1. 46 pages are taller than 11,000 px on a phone

- Why it matters: a phone reader scrolls past about 11,000 px of page with every answer closed, which the length rule W14 forbids. Long pages bury the stage and the practice questions.
- State: `site/scripts/phone-height.mjs` measured 51 of 112 pages over the limit at 390 px (fresh profile). Item 4 brought five under, with thin margins (pipeline-observability-at-500 is 12 px under). A returning reader sees about 311 px more than a fresh one. No test in the gate guards W14. `dimension-history` was 21,630 px at the final gate (21,014 px in the fresh-profile run).
- Where: `results/open-fixes/item4/baseline-fresh.txt`; c0ef6c02; `ledger/state/2026-12-01-laneA-11.md` "Still open".

### 2. Wording fixes on G4, B4 and B7, and short test-catalog rows (deferred item 5)

- Why it matters: the G4 rollback page compares a sliced range and should size its day-by-day check; the B4 curriculum row still carries a question mark on its cap; the B7 claim sheet keeps older wording than its page; some `tests/CATALOG.md` rows are too short to say what break they catch.
- State: deferred by the owner on 2026-11-30. Uncommitted edits exist and must be committed on their own, never with other work.
- Where: `ledger/lanes.md` item 5; `content/claims/b7.md`, `content/claims/g4.md`; `results/open-fixes/item5/`.

### 3. Review findings left open in batches 22 to 24 (deferred item 6)

- Why it matters: some OPEN findings in those review rounds are faults a reader would hit or statements that are wrong. Later batches fix those in their own fix pass; these three batches came before that rule.
- State: deferred by the owner on 2026-11-30. Each finding still needs a call: fix it, or list it as minor.
- Where: `ledger/lanes.md` item 6; `results/batch22/` to `results/batch24/` review files.

### 4. Rebuild the Iceberg partition evolution page (A6) to the paid standard (deferred item 8)

- Why it matters: A6 is one of the earliest pages and does not meet the quality bar of later batches. Its curriculum title is 78 characters and is cut short in the breadcrumb at 390 px. Its "How this was made" section is already gone (b1036b1d).
- State: deferred by the owner on 2026-11-30. Page-check still reports 3 base faults on it.
- Where: `ledger/lanes.md` item 8; `content/claims/a6.md`; `ledger/state/2026-12-01-laneA-11.md`.

### 5. Python tests that need Docker fail instead of skipping when Docker is off

- Why it matters: a contributor without Docker running sees red capture tests that say nothing about their change, and may stop trusting the suite.
- State: fixed on 2026-12-14. Tests marked `docker` are skipped when the engine does not answer (`tests/conftest.py`). With Docker unreachable: 1,408 passed, 70 skipped. With Docker on: 1,448 passed, 30 skipped. `scripts/check_table.py` no longer writes an empty `catalog.db` into the committed capture. Left open: the public copy does not ship that catalog, so four tests in `tests/tools/test_check_table.py` skip there, and the committed `table_checks.json` is not checked against a run.
- Where: `tests/conftest.py`; `tests/tools/test_check_table.py`.

### 6. The query-lab Replay test in vitest times out under load

- Why it matters: a gate run can fail on a timing fault, not a code fault. Each such failure costs a rerun and hides real failures in noise.
- State: fixed on 2026-12-14, with the other 5 s timeouts of a full run. Component tests run in a vm pool, which loads jsdom once per worker, and a run uses at most three workers. The few unit tests that start npm or scan the whole tree, and the board tests in `no-debezium`, have longer limits. Three runs in a row passed, 4,686 tests each, on a loaded 8-core machine.
- Where: `site/vitest.config.mts`.

### 7. Hudi wordmark on diagrams (owner call)

- Why it matters: Hudi appears on boards; every other tool shows its official logo, so a missing or wrong mark stands out.
- State: a product call left to the owner; not started.
- Where: `ledger/lanes.md`, last line of the open list.

### 8. Review of the encryption page (owner call)

- Why it matters: security wording must be exact; a wrong statement on encryption misleads readers more than most errors.
- State: a product call left to the owner; not started.
- Where: `ledger/lanes.md`, last line of the open list.

### 9. Repair of the C1b Kafka page (owner call)

- Why it matters: the owner marked the page for repair; readers of the streaming track meet it early.
- State: to be done after the curriculum is complete, which it now is (batch 37, 7f98d90b).
- Where: `ledger/lanes.md`, last line of the open list.

### 10. The final design gate's ranked open list

- Why it matters: these are the design faults the one Fable final gate saw across the site. The top one: `/questions/delete-a-user-everywhere/` showed no logo board in the screens checked, while every question page must have one. Others: the static figure is off the owner's taste (black borders, filled headers, capital mono titles), the h1 left edge differs between page types, the Deep dive and Next labels are right-aligned at the page end, the Iceberg hover card covers the layers it describes, and the header blur smears text behind the centre navigation.
- State: 15 items ranked. Item 10 addressed three of them (board fit at 1280, the question title block, the home start button); the rest are open.
- Where: `results/section-end/final-gate.md` "OPEN, ranked"; `results/section-end/summary.md`.

### 11. First-five-minutes score is 16 of 20; the target is 17

- Why it matters: the audit measures how fast a newcomer reaches the first useful moment. The home first screen is still a text list, and its right half is empty at 1440 px.
- State: 14 of 20 at the section end, 16 after item 10 (b1036b1d).
- Where: `results/section-end/design-f5m.md`; `results/item10/review-design.md`.

### 12. Layout faults left open by the item 10 review

- Why it matters: each is a visible fault on many pages. The stage block sits on a third left edge (x 313) on concept pages. At 390 px the sticky step bar covers part of the ad-click drawing, and the ad-click table is squeezed. The Deep dive sits off the page edge. On question pages the last breadcrumb repeats the h1. The Start or Continue button swaps its label one frame after load. The board-fit lever covers one board only.
- State: listed as OPEN in the review files; not in the owner's item 10 scope.
- Where: `results/item10/review-design.md`, `review-code.md`, `review-skeptic.md`; `ledger/state/2026-12-01-laneA-11.md`.

### 13. Stage bar faults on phones

- Why it matters: the stage is the main tool of every page. On a phone the first tap moves the Next button; the replay button widens on the last step; a Reveal leaves an extra paragraph gap.
- State: found in batches 36 and 37; the e2e stage-bar "Next moves" test is a known failure. The ZE-1 spec should name the stage's Next button.
- Where: `ledger/state/2026-12-01-laneA-11.md` "Batch 36/37 shared faults"; `results/section-end/summary.md`.

### 14. Breadcrumb track names differ from the home section titles (owner call)

- Why it matters: the crumb says "Method", "Questions", "Patterns" or "Modeling" while home and the menu use the full section titles, so the same place has two names.
- State: the crumb uses the curriculum `short` field by design (DL-N1); the wording is the owner's call in `content/curriculum.yaml`.
- Where: `ledger/state/2026-12-01-laneA-11.md` "Breadcrumb OPEN"; `site/src/components/page/crumbs.tsx`.

### 15. Iceberg file marks: a tap at 390 px can land on the neighbouring file

- Why it matters: on the Iceberg concept page a reader taps a file to inspect it; a wrong file means a wrong explanation.
- State: item 7 added 24 px hit squares; one tap at 390 px in Chrome still resolved to a neighbour. No real phone was checked.
- Where: `ledger/state/2026-12-01-laneA-11.md` "Item 7 OPEN"; `results/open-fixes/item7/`.

### 16. Dark theme second pass

- Why it matters: the site has a dark theme switch, but only the light theme was finished and approved, as the owner's rule required. Dark pages may have contrast and token faults no one has looked at.
- State: no dark pass is recorded.
- Where: `CLAUDE.md` "Light UI first, then dark UI"; `ledger/2026-11-26/logs.md`.

## Conflicts the playbook records

`playbook/README.md` "Conflicts and gaps" lists these. Kept for the record; settled ones are marked.

| No. | Conflict | Status |
|---|---|---|
| 1 | A results page built by a committed script is required, but neither the page nor `scripts/build_results.py` exists | open |
| 2 | Playwright MCP look required for every UI claim; page workers use specs and saved screenshots | open |
| 3 | Board components or the stack-diagram skill | settled: board components |
| 4 | The roster says ui-builder never writes a page's MDX; in practice it does | open in `docs/agents/roster.md` |
| 5 | Nobody owns `content/claims/` in the roster; the playbook gives it to docs-researcher | open in `docs/agents/roster.md` |
| 6 | The roster says Sonnet reviews; routing had put reviews on Opus and Fable | settled in practice by the 2026-11-30 routing (reviews on Sonnet or Haiku, 88cbfe17); the roster text is not yet checked |
| 7 | The global loop wants a reviewer per step; the project runs one round per batch | the project rule wins in practice |
| 8 | Plan 14 asks for three scale columns on production boards; built boards show one mid-size stack | open |
| 9 | Two older ledger files repeat rules the playbook holds | open |
| 10 | No first-five-minutes score in early batch reviews | settled for the site as a whole: item 9 scored it (14 of 20), item 10 raised it (16) |
| 11 | Page builders do not log design choices in `taste/decision-log.md` | open; item 10 logged DL-N2 and DL-N3 |
| 12 | UX-law debt open | settled: the debt file is empty (f51848b3) |
| 13 | The playbook lists the four troubleshooting topics as unbuilt | settled: all four are built on the question template (G2, G3, G8, I3) |
| 14 | Ponytail review of code and of tests run as two passes in one seat | open |
| 15 | `CLAUDE.md` still says flow explanations are marked "not captured"; TX-1 forbids such lines | open in `CLAUDE.md` |

## Older items the ledger never closed

Found in the ledger; no later entry closes them (not found by search).

| Item | Where |
|---|---|
| Two Kafka source cards cite non-official sources that a fix worker added to the allow-list | `ledger/2026-11-26/errors.md` "kafka-real" |
| Change data capture replay never proven on a real run | `ledger/2026-11-26/errors.md` "fix-py-finish" |
| Concept page script budget measured at 200 KB gzip against a 180 KB target | `ledger/2026-11-25/errors.md` |
| A type error in a Delta block component, left as is | `ledger/2026-11-26/errors.md` "atlas-data" |
| Curriculum `status` field not updated as batches closed: 105 draft, 7 planned (A6, H4, B2, I1, C1, C2, D4) at commit `5fe498c0` | `content/curriculum.yaml` |
| No runs file after 2026-11-29; model fields missing from runs rows since 11-27 | `ledger/<date>/runs.jsonl` |
| pyright is not in the gate | `playbook/scratchpad.md` |
| Four of eight automation items in the error-pattern plan not marked done: numbers against captures (3), short-form first use (6), link targets (7), a gate log scan (8) | `playbook/errors-and-patterns.md` "Automation order" |
