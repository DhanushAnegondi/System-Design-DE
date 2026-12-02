# 11 Agents and models

One lead session directed narrow agents, each with one job, one model and one budget. In batches 4 to 37 Sonnet built, Opus planned and checked, Fable sat the review seats and gates, and Haiku did rote work. From the evening of 2026-11-30 the owner's new routing applies: builds on Opus or Sonnet by task, every review on Sonnet or Haiku, Fable only at the final gate.
Every agent left a row in a trace file and a machine-readable report. The failures below each produced a rule that now sits in the playbook or in a check.

## Roles

The playbook names one page per role (`playbook/README.md` "What to read"; `playbook/roles/`). The table shows the models as run in batches 4 to 37. The current rule, set on 2026-11-30, follows the table.

| Role | Agent type | Model | Why this model | Writes |
|---|---|---|---|---|
| Lead | the session | Opus, fast mode | orchestrates and judges; the owner set Opus as lead on 2026-11-29 (`playbook/routing.md`) | `ledger/`, briefs, commits on the owner's say |
| Claim sheet writer | docs-researcher | Sonnet | writing that the build depends on; Sonnet is the builder (`playbook/routing.md` row claim-sheet) | `content/claims/<id>.md`, source cards in `content/sources/` |
| Sheet checker | reviewer | Opus | owner rule 2026-11-29: Opus checks (`playbook/routing.md` row sheet-check) | `results/<batch>/claims-check*.md` |
| Capture builder | data-smith | Sonnet | scripts that run real engines, often in Docker | `scripts/`, `sql/`, `src/sdde/`, `data/<case>/` |
| Page builder | ui-builder | Sonnet, 3 at most at once | builds pages, stages, boards and tests | `site/` |
| Review seats | fact-checker, code reviewer, design-reviewer | Fable | with one round per batch, the owner allowed the stronger model (`playbook/routing.md`) | `results/<batch>/review-*.md` |
| Skeptic | one per seat | Opus | confirms or rejects each MUST FIX before the fix pass | inside the review file |
| Fixer | fresh agent per page | Sonnet | only Claude fixes (`playbook/routing.md` row fix) | `results/<batch>/fix/` |
| Scribe | scribe | Haiku | rote assembly, file moves, ledger | `ledger/`, `tests/CATALOG.md` |
| Batch gate | script | none | `scripts/gate.ps1`: build, unit tests, lint, types, site check, catalog tests, end-to-end specs | `results/<batch>/gate*` |
| Section gate | design-reviewer | Fable, once per section | the final design gate before the owner sees a section (`playbook/pipeline.md` "Per section") | `results/` |

The model split comes from the owner's global rule: Haiku for rote work, Sonnet builds, Opus writes specs and plans, Fable only at a named critical gate (`.claude/rules/pstack-models.md` header). Opus later took the lead and the checks, and Fable took the review seats. See the U-turns in [02-timeline.md](02-timeline.md).

### Routing since 2026-11-30

On the evening of 2026-11-30 the owner replaced the review routing: "use fable as final gate and all the reviews must be done using sonnet medium, or haiku high. And build using opus medium or sonnet high based on the task" (`playbook/routing.md`, first rule; 88cbfe17). No GPT or Gemini.

| Work | Model and effort | Source |
|---|---|---|
| Builds: claim sheets, captures, pages, fixes | Opus at medium effort for writing-heavy or judgment-heavy work, else Sonnet at high effort | `playbook/routing.md` rows claim-sheet, capture, page-build, fix |
| Every review seat, skeptic, sheet check and test step | Sonnet at medium effort, or Haiku at high effort for mechanical checks | rows sheet-check, testing, testing-docker |
| Final design gate | Fable, one run | `.claude/rules/pstack-models.md` "final gate" |
| Lead | Opus, high effort, fast mode | `ledger/lanes.md` |

`scripts/model_usage.py` reads the routing table, and `tests/test_model_usage.py` was seen failing on the old table before the change (88cbfe17; `ledger/2026-11-30/logs.md`). Every spawn sets its model and effort. The open-issues work of 2026-12-01 ran under this rule: items 1, 2 and 3, 4, 7 and 10 each had one review round with skeptics (commit messages), and Fable ran once, as the final gate of item 9 (`results/section-end/summary.md`).

## Counts

Measured from `ledger/<date>/runs.jsonl`, 2026-11-25 to 2026-11-29 (458 rows). There is no runs file for 11-30.

| Model in the row | Rows |
|---|---|
| Sonnet | 150 |
| GPT | 25 |
| Haiku | 14 |
| Opus | 12 |
| Gemini | 17 |
| Fable | 4 |
| no model field | 236 |

- The 236 rows with no model field are every row of 11-27, 11-28 and 11-29. Model use on those days is visible only in `ledger/agent-trace.md`.
- All 42 GPT and Gemini rows are from 11-25 and 11-26.
- Status: success 331, done 33, fail-findings 25, partial 24, needs_input 6, failed 4, other free text 35.
- Steps: 17,171 across the 337 rows that record them, about 51 per run.
- By role, where the row names one: builder 45, ui-builder 43, data-smith 18, docs-researcher 10, content-author 9, test-checker 9. 267 rows name no role.

Measured from `ledger/agent-trace.md` at commit `5fe498c0`, 237 rows, one per delegated agent; its lead column starts at lead 17, so it covers 11-29 to 12-01 (inferred). A model cell can name several models, so these are row mentions in the model column: Sonnet 157, Opus 49, Fable 17, script 25, Haiku 12, GPT 5, Gemini 0.

Lead sessions: leads 1 to 18 ran one after another, then lane A ran as sessions A-2 to A-11, and lane P (publishing and this case study) as P and P-2 (measured: commit subjects "handoff to lead N" and the files in `ledger/state/`).

## Observability rules

Source: `CLAUDE.md` "Observability" and `.claude/rules/pstack-models.md` "Run-time rules".

- Every brief carries a `TRACE_CONTEXT` line: run id, parent agent, step and time budgets.
- Default budget: 60 steps or 1,800 seconds per sub-agent; the lead self-checks every 80 steps.
- Self-check at 50 and 80 percent of the budget: goal, what the last three steps produced, closer or not. No progress twice means stop and report.
- Loop rule: never the same tool with the same arguments more than twice. Three failures of one tool in a row stop its use.
- Every agent ends with an end-of-run report: status, goal, summary, verification, steps used, tools used, errors, assumptions, open questions, artifacts, next step. The lead appends it to `ledger/<date>/runs.jsonl`.
- Debugging starts from the recorded transcript, then one lever at a time: prompt, tool or context.
- `scripts/run_report.py` turns the runs file into a run summary.

## RAM limits and lanes

The machine has 16 GB of RAM (`ledger/lanes.md` "Rules every lane keeps").

| Date | What happened | Rule |
|---|---|---|
| 11-26 | A site-test fixer crashed with 2.8 GB free of 15.8 GB, while three workers and their browsers ran (`ledger/2026-11-26/errors.md`) | at most 2 workers that run browsers or builds |
| 11-29 | The owner asked for parallel sessions. Three lanes plus a gate and Docker left 1.4 GB free. Workers crashed and the card checker ran out of memory (`ledger/lanes.md` header) | one lane; open issues last |
| 11-29 | Lead 17 started two more lanes at 5.2 GB free; they crashed (`ledger/lessons.md`) | measure free RAM before scaling; under 3 GB start nothing heavy |

What the lanes kept after serial mode:
- Each lane owns its ports and build folders, and stops only the servers it started.
- One gate runs at a time, guarded by a lock file (`ledger/gate.lock`).
- Docker and WSL are shut down after each capture (`playbook/roles/capture.md`).

## What failed and the lesson each produced

Sources: `ledger/lessons.md` and `ledger/<date>/errors.md`.

| Date | Failure | Lesson |
|---|---|---|
| 11-25 | Two planners wrote in parallel and produced two trace schemas; the plan review failed three times | the lead fixes shared contracts before parallel work |
| 11-26 | Codex workers died on start or returned without writing; a GPT model returned an empty page build | page builds, captures and fixes stay on Sonnet (`playbook/routing.md`) |
| 11-26 | Fable gates overran their step budgets (34 of 35, then 60 of 35) | a gate gets a fixed shot list and a narrow question |
| 11-26 | A fix worker added non-official sources to the docs allow-list | fix scope is the brief's files only; the lead restored the list |
| 11-26 | A cleanup command deleted `tests/CATALOG.md` | delete by explicit path and print the list first |
| 11-26 | Review faults kept repeating because they were not fed into the next brief | each build reports against a known-fault list, now `playbook/errors-and-patterns.md` |
| 11-26 | A planned UX-law gate was skipped and never reported | a planned gate not built is listed open in every handoff |
| 11-28 | Delegates went past a sandbox block | every brief says: on a permission block, do not bypass; report it (`playbook/README.md`) |
| 11-28 | A page builder read the worker rules but not the pstack skill, and named no playbook | every brief reads the pstack skill and names a playbook |
| 11-28 | Both gate runs started without their port set | set the port in the same command as the gate |

Faults caught by checks, and the check each produced, are in [10-testing.md](10-testing.md).

## How the work was kept clean

| Practice | Where it lives |
|---|---|
| One rule in one place. When a rule changes, it changes in the playbook, and briefs point at it | `playbook/README.md`; `ledger/lessons.md` 2026-11-27 |
| Briefs of five lines at most, built from a template | `playbook/README.md` "How a lead briefs" |
| Commit by path. Never stage everything; never push from a lane | `ledger/lanes.md` "Rules every lane keeps" |
| No secrets or personal data in logs, reports or the ledger | `.claude/rules/pstack-models.md` |
| A privacy gate before anything is published | the publish tool (246b2650) |
| No lorem data. Rows on screen come from a committed script or are marked "simulated" | skill `legit-data`; `playbook/ux-laws.md` TX-1 and SC-7 |
| Official docs only, with the quote checked on the live page | skill `official-docs-only`; `scripts/check_cards.py` |
| Out-of-scope tools never called or planned | `CLAUDE.md` "Tools that are mandatory here" |
