# 05 UX laws

The owner named ten UX laws and asked that every page follow them. Each law became a few short rules with an id, a check and an enforcer.
About half are proven by a Playwright or unit test on every build. The rest are judged by a review seat looking at real screenshots.
Known breaks live in a debt file that may only shrink; it has been empty since 2026-12-01.

## Where the laws came from

On 2026-11-26 the owner listed the laws: Parkinson's law, serial position effect, Zeigarnik effect, selective attention, Jakob's law, peak-end rule, Miller's law, Hick's law, Fitts's law and the law of similarity (`taste/taste.md:11`). Later the same day the instruction was to follow them and enforce them (owner requests of 2026-11-26).

The meaning and the misuse of each law are written up in `taste/ux-laws.md`, one section per law (lines 27 to 231). That file also says which law wins when two pull against each other (line 232). The checkable rules, with ids, are in `playbook/ux-laws.md`. The owner's own words outrank every law (`playbook/ux-laws.md:4`).

Each id prefix names its law.

| Prefix | Law |
|---|---|
| SA | Selective attention |
| JA | Jakob's law |
| HI | Hick's law |
| MI | Miller's law |
| FI | Fitts's law |
| SI | Law of similarity |
| SP | Serial position effect |
| PE | Peak-end rule |
| ZE | Zeigarnik effect |
| PA | Parkinson's law |

Other families were added as the owner reviewed pages: R (references), HD (header), TX (page text), IC (icons), AR (connectors and boards), CD and AD (code and production architecture), DS (design system) and SC (screen).

## How to read the tables

- **Kind**: *test* means a spec or script fails the build. *review* means a review seat judges it from screenshots. *gate* means a scored audit before the owner sees a page. Several rules have both.
- **Design seat** and **fact seat** are two of the three parallel reviewers in one review round (`playbook/pipeline.md:58`; the design seat is defined at `playbook/ux-laws.md:4-6`). A passing machine check is not a look. The design seat still looks at the screens.
- **Debt** counts open breaks from `site/tests/e2e/ux-laws.debt.json`, per page.
- Rules are the playbook's wording, shortened. Spec files are in `site/tests/e2e/` unless the path says otherwise.

## The ten laws

| Id | Rule in plain words | How it is checked | Kind | Debt |
|---|---|---|---|---|
| SA-1 | Nothing moves at rest | Counts animation frames over 2 s; must be 0 (`ux-laws.spec.ts:116`) | test | none |
| SA-2 | One accent hue, only on live or just-written data | Design seat | review | none |
| SA-3 | Dimmed parts sit at opacity .25 to .3 | `ux-laws.spec.ts:142` | test | none |
| SA-4 | The step sentence sits under the stage and changes in the same frame as the data | `stage-bar.spec.ts` (order, concept pages), design seat | test, review | none |
| SA-5 | One moving focus at a time | Design seat, from mid-move shots | review | none |
| JA-1 | The control row is the stage frame's bottom bar. Esc closes, Space plays, arrows step | `stage-bar.spec.ts`, design seat | test, review | none |
| JA-2 | Left sidebar at 1440, menu button at 390, previous and next last | `navigation.spec.ts` | test | none |
| JA-3 | Links look like links. Navigation lists only built pages | `navigation.spec.ts` "planned pages quiet", design seat | test, review | none |
| HI-1 | At most 3 verbs per stage. An unordered segmented control has at most 3 options | `ux-laws.spec.ts:171` | test | none |
| HI-2 | A stage opens on step 0, paused, with a default selected | `ux-laws.spec.ts:171` | test | none |
| HI-3 | The sidebar opens only the current group | Design seat | review | none |
| HI-4 | At most 7 h2 per page | `ux-laws.spec.ts:198` | test | none |
| MI-1 | At most about 5 rows per container | `ux-laws.spec.ts:211` | test | none (4 pages until f51848b3) |
| MI-2 | State needed later stays on screen | Design seat | review | none |
| MI-3 | A read-out is at most 3 lines. A caption is one sentence | `ux-laws.spec.ts:226` | test | none (5 pages at 390 until f51848b3) |
| MI-4 | Production scale shows aggregates, about 5 groups at most | Design seat | review | none |
| FI-1 | Every control's hit area is at least 24 x 24 px | `ux-laws.spec.ts:237` | test | none (1 page, drawn targets, until f51848b3) |
| FI-2 | At 390 the control row stays in reach of the frame it drives | `stage-bar.spec.ts`, design seat | test, review | none |
| FI-3 | Hit areas are rest-pose shapes. Nav rows are clickable full width | Design seat | review | none |
| SI-1 | A bordered pill in the shell is a control. Static labels are plain mono text | Design seat | review | none |
| SI-2 | One meaning per mark. Every dashed stroke is registered | `ux-laws.spec.ts:465` | test | none |
| SI-3 | The shell looks and sits the same on every page | Design seat, against an approved page | review | none |
| SP-1 | The title block holds a title, a one-sentence prompt and one meta line | Design seat | review | none |
| SP-2, PE-2 | Practice is the last content section, then previous and next | `ux-laws.spec.ts:256`, `scripts/check_site.py` | test | none |
| SP-3 | The sidebar starts at Foundations and storage and ends at questions | Order of `content/curriculum.yaml`, which builds the sidebar | data | none |
| SP-4 | Each section opens with one sentence | `ux-laws.spec.ts:282` | test | none |
| PE-1 | Each stage has one named peak step whose read-out says what it proves | Design seat | review | none |
| PE-3 | The last step shows the settled state | Design seat | review | none |
| ZE-1 | The step is in the URL and survives a reload | `ux-laws.spec.ts:304` | test | none |
| ZE-2 | No streak, nag or completion meter | `ux-laws.spec.ts:319` | test | none |
| PA-1 | A question page states its time box in the meta line | Design seat | review | none |
| PA-2 | No countdown | `ux-laws.spec.ts:360` | test | none |
| PA-3 | Autoplay holds a step for its move plus reading time, then advances | `ux-laws.spec.ts:370`, `site/tests/component/autoplay-dwell.test.tsx` | test | none |

PA-3 is written as "move length plus 1200 ms". The player holds a step for its move time plus the longer of 1200 ms and 25 ms per caption character (`site/src/player/machine.ts:72-80`). A long sentence gets more reading time.

## References, header and page text

| Id | Rule in plain words | How it is checked | Kind | Debt |
|---|---|---|---|---|
| R1 | No citation or external link in the body. Deep dive is closed and holds at most 10 links | `ux-laws.spec.ts:411`, `smoke.spec.ts`, `check_site.py` | test | none |
| HD-1 | The section nav is centred on the viewport, not on the space left over | `section-nav.spec.ts` "middle" at 768, 1024 and 1440 | test | none |
| HD-2 | The reading block sits at the right. "Next up" is never the part dropped when space runs out | `section-nav.spec.ts` "middle" | test | none |
| HD-3 | Read count, bar and "Next up" animate once on change, never at rest, never under reduced motion | `section-nav.spec.ts` "animates", SA-1 spec | test | none |
| TX-1 | No provenance or disclaimer line on screen. The only data label is a small "simulated" | `site/tests/unit/no-provenance.test.ts`, design seat | test, review | none |
| TX-2 | No file path, script name or run location in page text | `site/scripts/page-check.mjs`, design seat | test, review | none |
| CD-1 | Code sits in a CodeCard, never bare on the page | `site/scripts/page-check.mjs`, design seat | test, review | none |

## Icons and connectors

| Id | Rule in plain words | How it is checked | Kind | Debt |
|---|---|---|---|---|
| IC-1 | A named product shows its official logo in its own colours | `site/tests/unit/arch-icons.test.ts`, `site/tests/component/static-board-icons.test.tsx` | test | none |
| IC-2 | A generic part shows a curated colour icon, never a grey box; one icon and colour per role | `arch-icons.test.ts`, `site/tests/unit/architecture-logos.test.ts` | test | none |
| IC-3 | No brand logo for something that is not that product | Fact seat | review | none |
| AR-1 | Connectors are smooth threads; no straight or right-angle runs | `board-threads.spec.ts`, `stage-threads.spec.ts`, design seat | test, review | none |
| AR-2 | Level boxes join with one slight arc; no forced S or mirrored wave | `board-threads.spec.ts`, `arch.test.ts` | test | none |
| AR-3 | Arrow heads are small and shared | Design seat | review | none |
| AR-4 | A label sits beside its own line and reads in the arrow's direction | `board-threads.spec.ts`, design seat | test, review | none |
| AR-5 | No wire passes behind a box | `board-threads.spec.ts`, `arch.test.ts` | test | none |
| AR-6 | Twin edges run in parallel lanes with the words outside | Design seat | review | none |
| AR-7 | Every data arrow has its real writer; no store-to-store edge | `arch-rules.test.ts`, fact seat | test, review | none |
| AR-8 | No arrow between two alternatives as if one feeds the other | Fact seat | review | none |
| AR-9 | Relationships follow the model's layout, for example a star with the fact in the middle | Design seat | review | none |
| AR-10 | Each actor connected, each moving thing travels, each pointer drawn | Design seat, mid-move shots | review | none |
| AR-11 | Board text at least 9 px at 390 | `board-text.spec.ts` | test | none |
| AR-12 | Official logos on architecture nodes | Design seat | review | none |
| AD-1 | The production architecture follows the owner's tiers reference | Design seat | review | none |
| AD-2 | On a tiers board, arrows may be straight or have rounded elbows | Design seat | review | none |

## Design system and screen

| Id | Rule in plain words | How it is checked | Kind | Debt |
|---|---|---|---|---|
| DS-1 | One accent, 4-point spacing, one radius scale | `npm run lint:tokens`, design seat | test, review | none |
| DS-2 | Motion only for state and interaction; reduced motion respected | Design seat | review | none |
| DS-3 | At most 2 slop tells, no hard ban | Design seat with `unslop-design` | review | none |
| DS-4 | Built from the owner's prototypes, not their page shells | Design seat | review | none |
| DS-5 | Light theme first and approved, then dark | Design seat | review | none |
| DS-6 | Meaning-carrying strokes at least 3:1; axe finds no critical issue | `smoke.spec.ts`, design seat | test, review | none |
| DS-7 | Every design choice logged with the default and two other options | `taste/tools/check_decisions.py` | test | none |
| DS-8 | First-five-minutes score at least 14 of 20 before a page is shown | `first-five-minutes-audit` | gate | none |
| SC-1 | No sideways scroll or clipping at 390 and 1440 | `spill.ts` in the specs, design seat | test, review | none |
| SC-2 | No sentence of the minimum length shown twice at one width | `check_site.py` repeat check | test | none |
| SC-3 | No literal markdown in built HTML | `check_site.py` | test | none |
| SC-4 | A card is sized to its content; a control with no data behind it is hidden | Design seat | review | none |
| SC-5 | Static boards plus the interactive view on every page | `check_site.py`, design seat | test, review | none |
| SC-6 | A phone gets its own composition, not the desk layout shrunk | Design seat | review | none |
| SC-7 | "Simulated" appears on every stage or table whose rows are not from a run, and nowhere else | Fact seat | review | none |

All rows come from `playbook/ux-laws.md`.

## Automated or review-only

`site/tests/e2e/ux-laws.spec.ts` holds 15 tests. Fourteen run once per width in a `test.describe` loop (line 112). One, SI-2, runs once over the source (line 465). Between them they cover 17 ids, with SP-2 and PE-2 sharing one test: SA-1, SA-3, HI-1, HI-2, HI-4, MI-1, MI-3, FI-1, SP-2, PE-2, SP-4, ZE-1, ZE-2, PA-2, PA-3, R1 and SI-2.

Other specs and scripts cover the header (`section-nav.spec.ts`), the stage bar (`stage-bar.spec.ts`), navigation, connectors (`board-threads.spec.ts`, `stage-threads.spec.ts`), board text, icons, tokens, page text and the page structure (`scripts/check_site.py`).

Review-only rules are the ones a machine cannot judge well: one moving focus (SA-5), what state the reader still needs (MI-2), whether the peak step is the right one (PE-1), whether an arrow has its real writer on a hand-drawn board (AR-7), the slop budget (DS-3) and whether a phone layout is its own composition (SC-6).

## The debt file

`site/tests/e2e/ux-laws.debt.json` lists breaks known when a test was added. The spec reads it and compares exactly, so a new or worse break fails, and a fixed break must be taken out of the file too (`site/tests/e2e/ux-laws.spec.ts:16-20`). The rule is to never add to it and to delete a line when it is fixed (`playbook/ux-laws.md:8`).

The file is empty (`{}`) since commit f51848b3 on 2026-12-01. The owner made an empty file a condition for the first public push (`ledger/lanes.md`, open item 7).

On 2026-11-30 it held 11 lines on 6 pages: MI-1 on 4 pages (6 breaks), MI-3 at 390 px on 5 pages (22 breaks) and FI-1 on `/concepts/iceberg-one-commit/` (33 drawn targets at 1440, 35 at 390) (measured, `results/open-fixes/item7/debt-before.json`, development repo). The debt sat on the earliest pages, built before the laws were tests.

How each law was cleared (f51848b3 commit message; `results/open-fixes/item7/`):

| Law | Fix |
|---|---|
| MI-1 | Example tables over 5 rows split into parts under one caption (source-target-reconciliation, delta-log-same-commit, kafka-partitions-offsets-groups, the idempotent load's snapshots by day). Size-estimate tables are exempt; the exemption is written in `playbook/ux-laws.md` |
| MI-3 | Stage read-outs cut to 3 lines or fewer at 390 px (errors-and-replay, iceberg-partition-evolution). With the owner's agreement the shared captions in `data/orders/captions/*.yaml` and the Kafka step text in `src/sdde/capture/kafka.py` were shortened too, and the traces rebuilt |
| FI-1 | 24 px transparent hit squares over the Iceberg file marks; the drawing is unchanged |

One lesson came out of it (`ledger/lessons.md`, 2026-12-01): an MI-1 exemption for size estimates had never matched, because the spec looked for a label the table card does not set. Fixing the selector changed the rule silently, so the exemption is now recorded in the playbook in the same commit. Read-out lines are measured with the spec's own method in a headless browser at 390 px; a headed browser over-counted one Kafka step as 4 lines.

Still open after item 7 (not debt, `ledger/state/2026-12-01-laneA-11.md`): a tap at 390 px once landed on the neighbouring Iceberg file mark, and no real phone was checked.

## First-five-minutes audit

Before any page is shown to the owner it gets a first-five-minutes audit (`first-five-minutes-audit` skill). An auditor walks the first five minutes a newcomer spends on the page, logs every friction step, scores it out of 20 and writes the fix list. The target is 14 or more (DS-8; project `CLAUDE.md`, design rules, owner rule of 2026-11-28).

It is a gate, not a test. It runs once per page in the same single review round as the design, fact and code seats.

At the section end on 2026-12-01 the whole site scored 14 of 20: a pass with no margin (`results/section-end/summary.md`). Its three top frictions were a static figure as the first view, no start action on the home page, and a subline about pointing. Item 10 fixed all three (topics open in the interactive view, one Start or Continue button, a value line with the topic count) and the score rose to 16 of 20 (b1036b1d; DL-N3 in `taste/decision-log.md`). The target of 17 was missed by one point: the home first screen is still a text list (`ledger/state/2026-12-01-laneA-11.md`).
