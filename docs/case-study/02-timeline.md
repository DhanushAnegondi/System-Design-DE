# 02 Timeline

Seven days, 2026-11-25 to 2026-12-01: a component lab, a first look, a redesign, batches 4 to 37 of up to three topics each through one fixed pipeline, then the open-issues work.
The owner changed direction often. Each change is listed below with the date it was set, the date it was reversed, and what replaced it.
A second table lists every fault the owner had to point out and the rule or check it produced.

Owner requests are paraphrased from the owner's prompt export. Times are the owner's local time. Commit ids come from `git log` on branch slice-1.

## Day by day

### 2026-11-25: plan, phase 0, component lab, first look

Owner requests:
- Leave the out-of-scope MCP servers (tool plug-ins for the agent) out of every plan (`CLAUDE.md` "Tools that are mandatory here").
- Stop asking for sign-in to tools that are already signed in.
- Late in the day: the prototypes were samples of a visual choice. Act as the data engineer and build a concept page and a question page, not a copy of the ingestion pipeline.

Built:
- Baseline and plan (a23a1337). Phase 0 tickets merged into slice-1 (`ledger/2026-11-25/logs.md`).
- The masterplan review failed three times (8 of 8 checks, then 5 blocking, then 1 blocking) before it passed. Two planners had written in parallel with no shared trace schema (`ledger/2026-11-25/errors.md`).
- A component lab: each prototype component ported and tested on its own route, light theme tokens measured first (78e4cf12).
- Final design gate for the first look passed (e0190354). The run then stopped to wait for an owner answer (f6bdd5ea).
- 224 commits, most of them merges of small tickets from separate worktrees (`git log`).

### 2026-11-26: redesign, production boards, full scope

Owner requests:
- Do not insist on running whole architectures in Docker. Later the same day: run the relevant parts in Docker, with clean data and no placeholder rows such as A0 or B0.
- Keep going until the website is finished.
- The topic list was wrong. Add ingestion patterns, error management and similar topics a senior data engineer would choose.
- Animate every component that can be animated. Partitioning needs a clean animation of how the table is split.
- Connectors look blunt. They must be smooth, like threads. No comments in on-screen SQL. Do not repeat the same short form across the site.
- The data-modeling interface must match the schema explorer of an earlier Data Modeling Atlas project: interactive and human-feeling.
- Add about ten named UX laws and follow them (see [05-ux-laws.md](05-ux-laws.md)).
- Leave out Trino and other minor tools. Use Postgres instead of Debezium.
- Keep the 2D, 3D and eye-level views, not only the interactive diagrams.
- Develop and review with pstack (a set of agent workflow playbooks) and ponytail (a code standard and code review). Do all 112 topics in order.
- Stop Docker and WSL (Windows Subsystem for Linux, which Docker runs on) after each Docker run; they hold most of the RAM.
- Claude builds and fixes; GPT and Gemini models review and debug.

Built:
- Shell redesign, hover preview, production board, on-page citations removed (4c85cd17).
- Production boards on every page; Spark replaces DuckDB on pages; schema explorer (a9d57adf).
- Modeling and patterns sections, query lab, star schema threads, no SQL comments on screen (fee86923).
- Method, modeling and idempotency pages; atlas schema explorer port; smooth threads everywhere (7ae65d71).
- Handoff to lead 4 with scope set to all 112 topics (e7627540).
- Codex workers (OpenAI's coding agent) died on start or returned empty; one build was reissued to Sonnet (`ledger/2026-11-26/errors.md`).

### 2026-11-27: playbook, batch pipeline, first batches

Owner requests:
- Stop the fix, verify, re-review loops. Do one review round.
- Production architectures need not run. A correct example that shows the flow and the data is enough. Real runs only for foundational topics.
- Arrows look like a symmetric wave. They should connect naturally and be small.
- Use GPT models as testers, rotate providers, and keep a program that tracks each provider's usage limit.
- Keep the simulation small. Remove labels and text that are not needed.
- Official icons appear on ingestion pages but not on patterns pages. Use them everywhere.
- Give agents agent-browser for search and reading, with Firecrawl as the fallback.
- Finish the topics at a paid, professional standard.

Built:
- UX-law checks and a glass section menu (1c9e5b4d).
- Batches 4 to 12: claim sheets, captures and pages for the M and P topics (20f79d4c to 42800c34).
- Debezium replaced by a generic log capture service on older boards and text (bf89ced4). Change data capture on streams and tasks (fbcfeab5).
- Calm connectors and small arrowheads on every diagram (7bc99632).
- The playbook: one folder that holds the pipeline, writing rules, UX laws and model routing (ea8b4a2d, 67674c49). A paid-standard quality bar (31be5331).
- Checks for faults that reviews kept finding, wired into the gate (6f85aa07).
- Official colour icons on every diagram; docs read with agent-browser (99286dee).

### 2026-11-28: page rules from batch 13, batches 13 to 21

Owner requests:
- When an architecture has no captured results, draw it beautifully. The owner then settled that the site's own board components win over the stack-diagram skill (`ledger/2026-11-28/handoff.md`; `ledger/2026-11-28/changes.md`).
- Include flow diagrams for software flow and data flow.
- Add Hudi. Go with the lead's recommendations on open questions.
- First-five-minutes audit target set to 14 of 20 (`CLAUDE.md` "Design rules").

Built:
- New page rules from batch 13: code in cards, a new architecture style, no "How this was made" section; a gate that runs without bash (553b50a6).
- Pages for concurrency limits, encryption, access control, partitioning, pruning, formats, Spark joins, Kafka sizing, storage choices, Parquet and compaction (5509c426 to 4fbcdf1f).

### 2026-11-29: STATE.md, lanes, then serial

Owner requests:
- Never re-read the whole context. Make re-reading visible.
- Agents must not stop and wait for the owner. Build a small prototype of the choice and proceed.
- On the larger plan: Opus leads, Sonnet builds, Fable for major changes and gates (`playbook/routing.md` reads it this way; the owner's text is ambiguous).
- 10:12, run parallel sessions and fix the open problems. 10:26, hold the parallel build; finish batches serially and do open issues at the end.
- 10:54, use Opus as reviewer as well; no other models from now on. Later, run the one review round on Fable.
- Each batch may need fixes, but the review itself runs once.
- Finish one thing at a time.

Built:
- Hudi, table formats compared, PostgreSQL MVCC pages (114cec45). Transformation, Airflow, Spark, backfill, Kafka delivery, structured streaming pages (9f16c151, 3aff1cf4).
- Batches 25 to 30 committed (25b10f1d, 5a34059e, 086c35e7, 25d300a3, 72348376, fab75513).
- Three parallel lanes ran and crashed workers at 1.4 GB free RAM; the owner stopped them (`ledger/lanes.md` header).

### 2026-11-30: serial lane A, batches 31 to 36, publish

Owner requests:
- Use the ego-lite browser first from the next batch.
- Make it faster, with no errors.
- Clean the published output of paths and personal details. Write a README with diagrams and limits.
- Push a slim version of the site with only the relevant files to the public repository.

Built:
- Batches 31 to 37 committed (ac1f3d00, e13424f1, 80f08f1c, 8f0133b0, af3a64a2, 8ac386ba, 7f98d90b). Batch 37 (J2) was the last row of the queue (`ledger/lanes.md`).
- Lane F scope cut to six open items; three deferred (`ledger/lanes.md` "Lane F open list").
- A publish tool: slim export of a commit to the public repo, with a privacy gate (246b2650). The exported copy's own tests pass without dev-only files (431f3932).

### 2026-11-30, evening: open item 1, model routing, the push held

Owner requests:
- New model routing: builds on Opus at medium effort or Sonnet at high effort, by task; every review on Sonnet at medium effort or Haiku at high effort; Fable only as the final gate (`playbook/routing.md`, first rule).
- A breadcrumb on every concept and question page: Home / track / topic (`ledger/state/2026-12-01-laneA-11.md`).
- Hold the first public push: "clear and clean implementation", everything accessible and clean first (`ledger/state/2026-11-30-laneP-2.md`).

Built:
- Open item 1: the hourly orders load no longer drops a change that an older transaction commits after a newer one was loaded. The source trigger now makes `updated_at` strictly increase per row; a two-session test was seen RED, then GREEN (14e4bf8e; `results/open-fixes/item1/`).
- The routing change, encoded in `playbook/routing.md`, `.claude/rules/pstack-models.md` and a test that failed on the old table (88cbfe17).
- The owner upgraded Git for Windows, so the publish clone can reach the public repo over https (`ledger/2026-11-30/logs.md`, lane P). Exports ran without a push from here on.

### 2026-12-01: open items, section-end steps, the owner's four calls

Owner requests:
- After item 9, four calls on the final gate's findings: remove "How this was made" from the pages that still had it; put the question title block on one left edge; make the question h1 the curriculum title with the prompt under it (left to the lead, decided as below); fit the architecture board at 1280 px and apply the first-five-minutes fixes (`ledger/state/2026-12-01-laneA-11.md` "Waiting on the user").
- Push the slim copy as a pull request, not straight to the main branch, and open issues from the open list (`ledger/state/2026-11-30-laneP-2.md`).

Built:
- Open items 2 and 3: every edge into a node gets its own arrowhead, and no board has a wire crossing. Over 118 boards at 1440 and 390 px, shared arrowheads went from 41 and 30 to 0 and 0, crossings from 16 and 16 to 0 and 0 (measured, 30a26b2a; `results/open-fixes/item2/`, `item3/`).
- The breadcrumb, on the shadcn breadcrumb restyled with site tokens (60711853; `results/open-fixes/crumbs/`).
- Open item 4: five pages brought under 11,000 px at 390 px by moving second-order detail behind Reveal. A new measuring script found 51 of 112 pages over the limit before the fix (measured, c0ef6c02; `results/open-fixes/item4/baseline-fresh.txt`).
- Open item 7: the UX-law debt file emptied (f51848b3; see [05-ux-laws.md](05-ux-laws.md)).
- A publish fix: the export pulls `origin main` by name, so the push tests pass (b5e69aab).
- Open item 9: the per-section steps over all 9 sections: full suites, the verify skill's 6 flows, a design look, the first-five-minutes audit (14 of 20) and one Fable final gate, which failed on 2 product calls (0bb7541a; `results/section-end/summary.md`).
- Item 10, the owner's four calls (b1036b1d; `results/item10/`): "How this was made" removed from 38 pages; question h1 is the curriculum title with the prompt as a lead paragraph; the board fits its frame at about 1280 px; topics open in the interactive view; home has one Start or Continue button and a line with the topic count. First-five-minutes score 14 to 16 of 20 (measured by the audit, `b1036b1d` message).
- The export keeps the claim sheets and leaves out `site/AGENTS.md` (3031d843, 5fe498c0).

## Batches and commits

One batch is three topics in curriculum order (`playbook/pipeline.md`). Commit subjects name the batch from batch 25 on. For batches 4 to 24 the commit range is inferred from the topics each subject names.

| Batches | Topics | Commits | Date |
|---|---|---|---|
| 4 to 5 | M1 to M4, P07, P08, change data capture | 20f79d4c, f2b9d3c2, fbcfeab5 (inferred) | 11-27 |
| 6 to 12 | M5 to M9, P01 to P05, P10 to P19, P30 | 50c5d85f to 42800c34 (inferred) | 11-27 |
| 13 to 21 | P20 to P29, P31, A0, A1, B8, C1b, Q1, Q2, G16 to G18, H1 to H5, E4 | fe8b888e to a2ae854e (inferred) | 11-28 to 11-29 |
| 22 to 24 | A4, A5, B4, B6, B7, G4, C2, C3 | 114cec45, 9f16c151, 3aff1cf4 (inferred) | 11-29 |
| 25 to 30 | C4 to C7, G2, G3, G5, G6, G12, G14, D1 to D3, D5 to D7, I2, I3 | 25b10f1d to fab75513 | 11-29 |
| 31 to 36 | E1 to E3, E5, E6, F1 to F5, G7 to G11, G13, G15, J1 | ac1f3d00 to 8ac386ba | 11-30 |
| 37 | J2 | 7f98d90b | 11-30 |

Topic ids per batch come from `results/batch<N>/` folder names and the batch queue in `ledger/lanes.md`. There are no batch 1 to 3 folders. Work before batch 4 sits in `results/sprint-1`, `results/sprint-2`, `results/redesign` and similar folders.

## U-turns

| Set | Decision | Reversed | What replaced it | Why |
|---|---|---|---|---|
| 11-25 | Build and approve every component on its own lab route before any page (`CLAUDE.md` "Component lab") | 11-25, late | One concept and one question first; lab routes stay dev only and never ship (`CLAUDE.md`, 2026-11-26 note) | The prototypes were samples of the visual language, not the product (`ledger/lessons.md` 2026-11-25) |
| 11-25 | Start small: one concept and one question, nothing wider until approved (`CLAUDE.md`) | 11-26 | Keep going to a finished site; all 112 topics in order (`ledger/2026-11-26/handoff.md`; e7627540) | The owner approved the first look and wanted the full site |
| 11-25 | Engine output on screen comes from real runs, for every page (`docs/masterplan.md` section 1 and M-2) | 11-26 and 11-27 | Whole architectures are flow explanations from cited docs; real runs only for a few foundational concepts (`CLAUDE.md`, relaxed 2026-11-26) | Running whole architectures was slow and often impossible locally; the owner said a correct example is enough |
| 11-25 | Every sentence links its official doc on screen; flows marked "not captured" (`docs/masterplan.md` section 1; `CLAUDE.md`) | 11-26 and 11-27 | Citations moved to the Deep dive (4c85cd17); no provenance or disclaimer line on screen, only a small "simulated" label (`playbook/ux-laws.md` TX-1) | The owner had to point out the provenance lines (`ledger/lessons.md` 2026-11-27) |
| 11-25 | Architecture diagrams drawn with the stack-diagram skill (`CLAUDE.md` before 11-28) | 11-28 | The site's own board components with official logos (`CLAUDE.md`; `playbook/README.md` conflict 3) | Owner's answer recorded by lead 15 (`ledger/2026-11-28/changes.md`) |
| 11-25 | Debezium as the change data capture example | 11-26 | Postgres and a generic log capture service (bf89ced4); capture on streams and tasks (fbcfeab5) | Owner asked for Postgres instead of Debezium and no minor tools |
| 11-25 | Global loop: a reviewer after every step, up to 3 correction cycles | 11-27 | One review round per batch, then one fix pass (`playbook/pipeline.md`; `playbook/README.md` conflict 7) | Work was stuck in fix and re-review loops while 101 topics waited (`ledger/lessons.md` 2026-11-27) |
| 11-27 | One round: minor findings stay listed as OPEN | 11-29 | The fix pass fixes every MUST FIX plus each OPEN item a reader would hit (`playbook/pipeline.md` step 6) | Batches 26 and 27 closed with 85 OPEN items (`ledger/lessons.md` 2026-11-29) |
| 11-26 (GPT and Gemini first used 11-25) | Claude builds and fixes; GPT and Gemini review and debug (`ledger/2026-11-26/user-request-correctness-nav.md`) | 11-27 | GPT and Gemini also as testers, rotated, with a usage tracker (`scripts/model_usage.py`) | Spread usage across providers |
| 11-27 | GPT and Gemini review and test | 11-29, 10:54 | Opus reviews and checks; no other models (`playbook/routing.md`) | Owner decision; GPT and Gemini could not reach localhost, Docker or live docs here (`playbook/routing.md`) |
| 11-29, 10:54 | Opus on every review | 11-29, later | Fable on the three review seats (one reviewer each for facts, code and tests, design), one Opus skeptic per seat (a second reviewer that confirms or drops each finding) (`playbook/routing.md`) | With one round only, the owner allowed the stronger model |
| 11-20, global rule | Up to 3 parallel file-disjoint workers; 11-29 10:12 parallel sessions allowed | 11-29, 10:26 | Serial: one lane, at most 2 heavy workers, check free RAM first (`ledger/lanes.md`) | Three lanes left 1.4 GB free; workers crashed (`ledger/lessons.md` 2026-11-29) |
| 11-25 | Dated `handoff.md` per session, read by the next lead | 11-29 | `STATE.md` only, rewritten in place, 8 KB at most; later one state file per session in `ledger/state/` (`CLAUDE.md` "Session start") | Handoffs grew and each lead re-read them (`ledger/lessons.md` 2026-11-29) |
| 11-25 | Firecrawl for docs search and fetch (`docs/agents/roster.md`) | 11-27 | agent-browser first, Firecrawl fallback (`playbook/browsing.md`; 99286dee) | To keep within the tool budget |
| 11-27 | agent-browser first for browsing | 11-30 | ego-lite first for page looks and checks from batch 36; Playwright MCP fallback (`ledger/state/2026-11-30-laneA-6.md`) | Owner reported it faster for agent automation |
| 11-26 | A "How this was made" section on pages | 11-28 | No such section on new pages; allowed only on slugs in `content/made-pages.txt` (553b50a6; `scripts/check_site.py`) | Batch 13 page rules |
| 11-20, global rule | Opus writes specs and plans only, never leads a build | 11-29 | Opus is the lead in fast mode; Sonnet still builds (`playbook/routing.md`; `ledger/lanes.md`) | Owner's larger plan; text ambiguous, routing.md records the reading |
| 11-29, later | Fable on the three review seats, Opus skeptics and checks | 11-30, evening | Builds on Opus medium or Sonnet high by task; every review, skeptic, check and test on Sonnet medium or Haiku high; Fable only at the final gate (88cbfe17; `playbook/routing.md`) | Owner decision |
| 11-28 | "How this was made" kept on the 38 pages built before batch 13 (`content/made-pages.txt`) | 12-01 | Removed from every page; `scripts/check_site.py` refuses it everywhere (b1036b1d) | The Fable final gate failed it; the owner said remove it |
| 11-25 | Question h1 is the whole interview prompt (deliberate, `results/section-end/summary.md`) | 12-01 | h1 is the curriculum title; the prompt is one lead paragraph under it (DL-N2 in `taste/decision-log.md`; b1036b1d) | The final gate failed the title block; the owner left the choice to the lead |
| 11-25 | Board toggle opens on the static view first | 12-01 | Topics open in the interactive view; `?view=static` selects static (DL-N3; b1036b1d) | First-five-minutes audit: a newcomer landed on the static figure |
| 11-30 | Each batch commit exported and pushed to the public repo (`ledger/lanes.md` "Rules every lane keeps") | 11-30, evening | Export without push until the UX-law debt is empty and the site is clean; the first push goes as a pull request (`ledger/state/2026-11-30-laneP-2.md`) | Owner decision |

## Corrections the owner had to make

Each row is a fault the owner found before the agents did. Sources are `ledger/lessons.md` unless named.

| Date | What the owner pointed out | Rule it produced | Enforced by |
|---|---|---|---|
| 11-25 | MCP tools kept asking for sign-in | Firecrawl is signed in; never ask again (`CLAUDE.md`) | brief |
| 11-25 | A lab of copied parts before any page | Get a readable concept or question in front of the owner early | brief (`CLAUDE.md` "Start small") |
| 11-25 | The lead guessed a dark-first theme and a wrong repo for the hairline figures | Light first, then dark; ask before installing a guess (`CLAUDE.md`) | brief |
| 11-26 | Topic choices were wrong for a senior data engineer | Curriculum rewritten twice (`docs/plan/11-curriculum-v2.md`, `docs/plan/14-curriculum-v3.md`) | `content/curriculum.yaml` sets build order |
| 11-26 | Placeholder rows such as A0 and B0 | Clean data that a script produces | skill `legit-data`; fact seat |
| 11-26 | Theory without animation for partitioning and table formats | 2D, 3D and eye-level figures where they help (`playbook/isometric.md`) | review seat |
| 11-26 | Blunt connectors, SQL header comments on screen, a short form repeated, the same text twice | Curved threads from one component; SQL comments stripped; no abbreviation on controls; one fact once per screen | test (`site/tests/e2e/board-threads.spec.ts`); script (`scripts/check_site.py` repeated-sentence check) |
| 11-26 | Docker and WSL held most of the RAM | Stop Docker and WSL after each run | brief (`playbook/roles/capture.md`); `ledger/lanes.md` |
| 11-27 | Stuck in fix, verify and re-review loops | One review round per batch; builder checks its own fix | `playbook/pipeline.md` |
| 11-27 | Provenance lines on screen; header navigation off centre | TX-1, HD-1 to HD-3 (`playbook/ux-laws.md`) | test (`site/tests/unit/no-provenance.test.ts`, `site/tests/e2e/section-nav.spec.ts`) |
| 11-27 | Connectors drawn as mirrored S waves with big heads | One slight arc; a test asserts the shape | test (board thread specs); 7bc99632 |
| 11-27 | Rules scattered across briefs; project agents unused | `playbook/` is the one source; briefs point at it | brief template in `playbook/README.md` |
| 11-27 | Official icons missing on pattern pages | Official colour icons on every diagram (99286dee) | review seat; no dedicated test found |
| 11-27 | Labels and text that are not needed | Only a small "simulated" label where rows are not from a run (TX-1, SC-7) | test (`site/tests/unit/no-provenance.test.ts`); fact seat |
| 11-29 | Each lead re-read growing handoffs | `STATE.md` only, 8 KB | hook outside the repository; `CLAUDE.md` |
| 11-29 | The parallel build broke things | Serial lanes; free RAM measured before scaling | `ledger/lanes.md` rules |
| 11-29 | "One round" read as "leave OPEN items open" | Fix every MUST FIX plus reader-hit OPEN items | `playbook/pipeline.md` step 6 |
| 11-29 | The one-round rule had to be restated a second time | Same rule; review runs once, fixes per batch | `playbook/routing.md` |
| 11-30 | The work was getting slower | Speed comes from less scope, never fewer checks; lane F cut to six items | `ledger/lanes.md` "Lane F open list" |
| 11-30 | Pages had no breadcrumb | Home / track / topic on every concept and question page | test (`site/tests/component/crumbs.test.tsx`; 60711853) |
| 11-30 | A push before the site met its own laws | No push while `ux-laws.debt.json` holds an entry | brief (`ledger/lanes.md` item 7); the debt spec |
| 12-01 | "How this was made", the title block and a static first view, after the final gate | Item 10: section refused on every page, one left edge, Interactive first, a Start button | script (`scripts/check_site.py`); tests (`site/tests/component/board-view.test.tsx`, `home-start-button.test.tsx`) |

Agents found many more faults themselves. Those rules are in [11-agents-and-models.md](11-agents-and-models.md) and [10-testing.md](10-testing.md).

## Side threads not covered

The owner also asked, in the same sessions, about a reusable agent harness kept in a separate repository, about hosting options for running agents on a remote machine, and about third-party repositories. None of that changed the site, so this case study leaves it out (owner prompt export, 11-27 to 11-30).
