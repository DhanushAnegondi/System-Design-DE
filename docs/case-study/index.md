# How System Design for Data Engineers was built

A case study of a seven-day build, 2026-11-25 to 2026-12-01, in which one owner directed AI agents to make a site that teaches data-engineering system design.
It records what the owner asked for, every change of direction and correction, and the pipeline, checks and agents that came out of them.
Each claim points at the file it comes from; each number is marked measured or inferred.

## Modules

| Module | What it covers |
|---|---|
| [01-overview.md](01-overview.md) | What the site is, who it serves, the outcome in numbers, how to read the rest |
| [02-timeline.md](02-timeline.md) | Day by day requests and builds, batches and commits, the U-turns table, the corrections table |
| [03-architecture.md](03-architecture.md) | How the site, the content pipeline and the checks fit together |
| [04-components-and-ui.md](04-components-and-ui.md) | Components ported from the owner's prototypes, tokens, light first then dark |
| [05-ux-laws.md](05-ux-laws.md) | The UX laws the owner named, their rule ids, checks and the debt file |
| [06-diagrams.md](06-diagrams.md) | Board components, official logos, thread connectors, isometric figures |
| [07-interactive.md](07-interactive.md) | The stage player, variant switches, inspect cards and practice questions |
| [08-page-layout.md](08-page-layout.md) | The three page templates, two readers per page, the phone composition |
| [09-data.md](09-data.md) | Where every row and number comes from: captures, scripts and arithmetic |
| [10-testing.md](10-testing.md) | Tests first, RED and GREEN evidence, mutation checks, the batch gate |
| [11-agents-and-models.md](11-agents-and-models.md) | Roles, which model ran each and why, counts, observability, failures and lessons |
| [12-open-items.md](12-open-items.md) | What is still open and where each item is tracked |
| [13-updating.md](13-updating.md) | How to keep the site and this case study current |

## About the paths

Paths under `ledger/`, `taste/`, `playbook/`, `results/`, `agent-skills/`, `.claude/` (including the named skills such as `official-docs-only` and `legit-data`), `docs/` (other than `docs/case-study/` and `docs/plan/02-design-system.md`), `components/`, `scripts/publish/`, `scripts/gate.ps1` and `scripts/gate.sh`, and the root `CLAUDE.md` name files in the private development repository. They are not in the public repository. They are cited so the record can be checked by anyone with access.

## One page

All modules on one page: [case-study.html](case-study.html) (generated from these files).
