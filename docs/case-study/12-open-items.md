# 12 Open items

This module lists what is still open on 2026-11-30, and where each item is tracked. Nothing here is fixed by writing it down.
The main list is the lane F open list in `ledger/lanes.md`. The rest are conflicts the playbook records but does not settle, product calls for the owner, and older items the ledger never closed.

## Work in progress

| Item | State | Where |
|---|---|---|
| Batch 37, topic J2 | page built; review round and gate pending | `ledger/lanes.md` batch queue; `ledger/state/2026-11-30-laneA-7.md` |
| Publishing the slim public copy | export tool committed (246b2650); the local git install lacks https support, so the first push needs a repaired git or a Python git client | `ledger/2026-11-30/errors.md` |
| Commits | 293 commits on branch slice-1 up to 8ac386ba; the development branch itself is never pushed | `git log`; `ledger/lanes.md` "Never push" |

## Lane F open list

Scope set by the owner on 2026-11-30: items 1, 2, 3, 4, 7 and 9, in that order. Items 5, 6 and 8 are deferred (`ledger/lanes.md` "Lane F open list").

| No. | Item | In scope | Where |
|---|---|---|---|
| 1 | The idempotent hourly orders load can refuse a later change, because `updated_at` holds the transaction start time | yes | `results/batch24/fix/sheets.md` |
| 2 | Fan-in edges share one arrowhead on some boards; root cause in the layout code at `site/src/components/preview/layout.ts:155`; also open review items from batch 25 | yes | `results/batch26/review-design.md` |
| 3 | Diagram crossings: parquet-inside at 1440 px, small-files-and-compaction at 390 px; a shared board caption clips at 390 px | yes | `ledger/lanes.md` |
| 4 | Phone pages over 11,000 px tall: E4 11,230, H4 11,457, H5 11,711 | yes | `ledger/lanes.md` |
| 5 | Wording fixes (G4 rollback, B4 curriculum row, B7 claim sheet) and short rows in the test catalog | deferred | `content/claims/b7.md`; `tests/CATALOG.md` |
| 6 | Open review items in batches 22 to 24 | deferred | `results/batch22/` to `results/batch24/` |
| 7 | Clear the UX-law debt file; required before any push | yes | `site/tests/e2e/ux-laws.debt.json` |
| 8 | Rebuild the A6 partition evolution page to the paid standard, which removes its "How this was made" section | deferred | `content/claims/a6.md` |
| 9 | When a curriculum track is complete, run its section steps: full suites, a Playwright pass, the first-five-minutes audit, one Fable design gate, the run report | yes | `playbook/pipeline.md` "Per section" |

## UX-law debt

The debt file holds known breaks that tests tolerate until they are fixed. It may only shrink ([05-ux-laws.md](05-ux-laws.md)). Contents on 2026-11-30 (measured, `site/tests/e2e/ux-laws.debt.json`):

| Law | Pages and count |
|---|---|
| MI-1 | delta-log-same-commit 1, kafka-partitions-offsets-groups 1, source-target-reconciliation 2, idempotent-hourly-orders-load 2 |
| MI-3 at 390 px | errors-and-replay 4, iceberg-one-commit 4, iceberg-partition-evolution 5, kafka-partitions-offsets-groups 5, idempotent-hourly-orders-load 4 |
| FI-1 drawn, 1440 px | iceberg-one-commit 33 |
| FI-1 drawn, 390 px | iceberg-one-commit 35 |

`playbook/README.md` conflict 12 also names SI-2. SI-2 is no longer in the file.

## Product calls for the owner

Not for lane F; the owner decides (`ledger/lanes.md` last line).

- The Hudi wordmark on diagrams.
- A review of the encryption page.
- A repair of the C1b Kafka page, after the curriculum is done.

## Conflicts the playbook records

`playbook/README.md` "Conflicts and gaps" lists these and does not settle them. Conflict 3 is settled (board components win), and so is conflict 13 below.

| No. | Conflict | Status |
|---|---|---|
| 1 | A results page built by a committed script is required, but neither the page nor `scripts/build_results.py` exists | open; the file is still missing (measured) |
| 2 | Playwright MCP look required for every UI claim; page workers use specs and saved screenshots | open |
| 4 | The roster says ui-builder never writes a page's MDX; in practice it does | open in `docs/agents/roster.md` |
| 5 | Nobody owns `content/claims/` in the roster; the playbook gives it to docs-researcher | open in `docs/agents/roster.md` |
| 6 | The roster says Sonnet reviews; routing now puts reviews on Opus and Fable | open in `docs/agents/roster.md` |
| 7 | The global loop wants a reviewer per step; the project runs one round per batch | the project rule wins in practice |
| 8 | Plan 14 asks for three scale columns on production boards; built boards show one mid-size stack | open |
| 9 | Two older ledger files repeat rules the playbook holds | open |
| 10 | No first-five-minutes score found in early batch reviews | open; tied to lane F item 9 |
| 11 | Page builders do not log design choices in `taste/decision-log.md` | open |
| 12 | UX-law debt open | lane F item 7 |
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
| Dark theme second pass: light was finished first by rule; no dark pass is recorded | `CLAUDE.md` "Light UI first, then dark UI"; `ledger/2026-11-26/logs.md` lists dark theme as not run |
| Curriculum `status` field not updated as batches closed: 104 draft, 8 planned (A6, H4, B2, I1, C1, C2, D4, J2) at commit `8ac386ba` | `content/curriculum.yaml` |
| No runs file for 2026-11-30; model fields missing from runs rows since 11-27 | `ledger/<date>/runs.jsonl` |
| Four of eight automation items in the error-pattern plan not marked done: numbers against captures (3), short-form first use (6), link targets (7), a gate log scan (8) | `playbook/errors-and-patterns.md` "Automation order" |
