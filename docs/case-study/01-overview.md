# 01 Overview

The site teaches data-engineering system design: core concepts, interview questions, and the data flow behind each, shown with boards, simulators and animation.
It was planned and built in six days, 2026-11-25 to 2026-11-30, by one owner directing AI agents. This module states what was built, for whom, and how to read the rest.

## What the site is

- One site where a data engineer learns system design by watching the mechanism (`docs/masterplan.md` section 1).
- Two main page types share one dataset. A concept page shows how a thing works inside. A question page works an interview-style design problem end to end (`docs/masterplan.md` section 1).
- A third type, troubleshooting, is in the curriculum with 4 rows (`content/curriculum.yaml`).
- Each page carries a stage the reader can step through, production boards drawn with official logos, tables, practice questions and a closed Deep dive (see [08-page-layout.md](08-page-layout.md) and [07-interactive.md](07-interactive.md)).

## The two rules that shape everything

| Rule | Where it lives | How it is checked |
|---|---|---|
| Every technical claim about a tool comes from its official documentation | `CLAUDE.md` "The user's mandates"; skill `official-docs-only` | `scripts/check_cards.py` checks that each source card's quote is on the live page and the host is on an allow-list |
| Every number and row on screen comes from a committed script; engine output comes from a real run of that engine | `CLAUDE.md`; skill `legit-data` | capture scripts rerun to the same output; RED, GREEN and mutation files per batch under `results/` |

The second rule was relaxed on 2026-11-26. Whole architectures are explained from cited docs, not run. Real runs are kept for a few foundational concepts (`CLAUDE.md` "The user's mandates"). See [02-timeline.md](02-timeline.md).

## Who it serves

- A beginner who reads from the top and needs every term explained.
- An experienced candidate who skims the top and reads the depth below.
- Each page is written for both readers at once (`playbook/writing.md`; [08-page-layout.md](08-page-layout.md)).
- A beginner on `/concepts/iceberg-one-commit/` steps through one commit and watches the files and manifest entries appear, with each term defined where it first appears.
- A candidate on `/questions/idempotent-hourly-orders-load/` reads the sizing (1,500,000 change rows a day, 62,500 an hour), the failure cases and the practice questions, which can be answered before the answers are opened.

## Outcome so far

Counts measured at commit 8ac386ba (batch 36, the last committed batch), with `git ls-tree` and `git show` at that commit, never the working tree. Rows without a commit are measured on 2026-11-30.

| Measure | Value | Source |
|---|---|---|
| Topics planned | 112 across 9 tracks | `content/curriculum.yaml`, rows with a track |
| Topics by type | 91 concept, 17 question, 4 troubleshooting | `content/curriculum.yaml` |
| Topics by track | storage 13, ingestion 10, modeling 10, streaming 10, quality 13, platform 13, method 3, questions 9, patterns 31 | `content/curriculum.yaml` |
| Page files | 91 concept files, 20 question files | file count of `site/src/content/concepts` and `site/src/content/questions` |
| Batches | batches 4 to 36 closed; batch 37 (topic J2) in progress and not committed; the queue ends at 37 | `ledger/lanes.md` batch queue |
| Commits | 293 on branch slice-1, up to 8ac386ba | `git log` |
| Commits per day | 11-25: 224, 11-26: 7, 11-27: 30, 11-28: 14, 11-29: 12, 11-30: 6 | `git log --date=short` |
| Agent runs logged | 458 rows, 11-25 to 11-29 | `ledger/<date>/runs.jsonl` |
| Agent trace rows | 115 | `ledger/agent-trace.md` |
| Unit and component tests in one batch gate (the scripted build and test run that closes each batch) | 4,501 passed, 39 skipped, 192 files | batch 36 gate, `results/batch36/gate-fix/vitest.txt` |
| Owner text messages | 141, plus 323 screenshot-only messages | owner prompt export, counted per day |
| Days | 6 | 2026-11-25 to 2026-11-30 |

Two caveats:

- The curriculum `status` field reads 104 draft and 8 planned. It was not updated as batches closed, so the batch queue in `ledger/lanes.md` is the better progress record (inferred from comparing the two).
- The 224 commits on 11-25 are mostly small merges of phase 0 and component lab tickets from separate worktrees (`git log`, subjects starting "merge:").

## What did not go as planned

- The first day built a lab of components before any page existed. The owner stopped it and asked for one concept and one question first (`ledger/lessons.md` 2026-11-25).
- Most first review verdicts were FAIL. The design review failed its one round in all 28 batches from 10 to 37 (measured: first VERDICT line of each `results/batch<N>/review-design.md`). The fix pass then closed the MUST FIX items before the gate.
- The owner had to point out the same classes of fault more than once. Each repeat became a rule, a test or a script ([02-timeline.md](02-timeline.md) corrections table).
- Running three build lanes at once on a 16 GB machine crashed workers on 11-29 (`ledger/lanes.md` header).

## How to read this case study

| Module | Read it for |
|---|---|
| [02-timeline.md](02-timeline.md) | what the owner asked for each day, every change of direction, every correction |
| [03-architecture.md](03-architecture.md) | how the site and its pipeline fit together |
| [04-components-and-ui.md](04-components-and-ui.md) to [08-page-layout.md](08-page-layout.md) | the UI: components, UX laws, diagrams, interactive parts, page layout |
| [09-data.md](09-data.md), [10-testing.md](10-testing.md) | where numbers come from and how they are proven |
| [11-agents-and-models.md](11-agents-and-models.md) | which agent and model did each job, and what failed |
| [12-open-items.md](12-open-items.md) | what is still open and where it is tracked |
| [13-updating.md](13-updating.md) | how to keep the site and this case study current |

Some cited paths are in the private development repository only; [index.md](index.md) lists which.
