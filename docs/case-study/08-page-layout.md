# 08 Page layout

Concept and question pages follow fixed templates whose section ids `scripts/check_site.py` checks; a third, troubleshooting, reuses the question route and ids (all four troubleshooting topics are built on it). The page opens with the problem and a stage, and ends with Practice and a closed Deep dive.
Each page is written for two readers at once: a beginner who reads from the top, and a senior engineer who skims the top and reads the depth below.
A phone gets its own composition and a length limit.

Pages are prerendered as a Next.js static export, with MDX prose and generated data joined at build ([module 03](03-architecture.md)). The player, the board toggle and the header run as client components on top, and a theme script sets light or dark before hydration (`site/src/app/layout.tsx`).

## The shell

| Part | What it does | Pointer |
|---|---|---|
| Section capsule | One glass capsule of four section groups (Learn, Modeling, Interview, Patterns) with a sliding highlight, centred on the viewport | DL-NAV1 at `taste/decision-log.md:768`; HD-1 |
| Reading block | At the right: Continue reading, the read count with its bar, and Next up | HD-2 |
| Motion in the header | Read count, bar and Next up title animate once when they change, never at rest, never under reduced motion | HD-3 |
| Sidebar | Starts at Foundations and storage, ends at questions; opens only the current group, with the page's sections nested under it | SP-3, HI-3, DL-09 at `taste/decision-log.md:170` |
| Ground | Pure white | DL-21; [module 04](04-components-and-ui.md), colour |
| Grid | One shared left edge and two stage widths | DL-22 at `taste/decision-log.md:313` |
| Breadcrumb | Home / track / topic, first line of the title header on every concept and question page. The track is the curriculum short name and links to its section on home; the topic is the curriculum title, cut to one line at 390 px | DL-N1 in `taste/decision-log.md`; `site/src/components/page/crumbs.tsx`; 60711853 |
| Home start | One primary button, "Start with" the first topic, that reads "Continue with" the next topic for a returning reader, and one value line with the built-topic count | DL-N3 in `taste/decision-log.md`; `site/src/components/nav/start-button.tsx`; b1036b1d |

The header shows reading state and no topic links (DL-33, `taste/decision-log.md:456`). "Next up" is never the part dropped when space runs out (HD-2). Header rules come from the owner on 2026-11-27 (`playbook/ux-laws.md`, header table). Code: `site/src/components/nav/section-nav.tsx`, `nav/reading-bar.tsx`, `page/site-menu.tsx`. Tests: `site/tests/e2e/section-nav.spec.ts`.

![A concept page at 1440](figures/08-concept-page-top-1440.png)

## Title block and first screen

The title block holds the title, a one-sentence prompt and one meta line (SP-1). On a question page the h1 is the curriculum title, and the interview prompt is one lead paragraph under it (DL-N2 in `taste/decision-log.md`, 2026-12-01). Until then the h1 was the whole prompt; the final design gate failed the block and the owner left the choice to the lead. The title block, the view toggle and "Try it" share one left edge at 1440, 1280 and 390 px (b1036b1d). The browser tab title is the curriculum title on every page (0bb7541a). On a concept page the meta line reads "Type: concept." On a question page it gives the type, the pattern, the format and the time box, for example "Format: Deep dive, 30 minutes" (PA-1). A one-line "Try it:" instruction sits beside the meta line, such as "Try it: choose Interactive, then press next." (after it on a question page, just before it on a concept page).

Under that sits the board toggle. Topics open in the interactive view, the stage; `?view=static` selects the static figure (DL-N3 in `taste/decision-log.md`; `site/tests/component/board-view.test.tsx`). Until 2026-12-01 Static came first; the first-five-minutes audit found that a newcomer landed on the static figure. On question pages the architecture board fits its frame at about 1280 px without an inner scroll (b1036b1d; lever `site/scripts/board-fit.mjs`). A row of section links follows the first board.

## Concept page

Section ids are fixed by `scripts/check_site.py` (`CONCEPT`): `head need walk flow size checks prod practice sources` (`playbook/writing.md:35`).

| Order | Slot | Content |
|---|---|---|
| 1 | head | Title, one-sentence promise, meta line |
| 2 | need | "The problem" in everyday words, then about 3 requirements |
| 3 | walk | The stage: one moving focus, one named peak step, settled last step |
| 4 | flow | The mechanism with captured rows and exact commands |
| 5 | size | Sizing from stated assumptions |
| 6 | checks | "Checks you can run": what to do and what to expect |
| 7 | prod | Production board, then the senior layer: cost, failure modes, when not to use it |
| 8 | practice | Time box and 3 to 5 questions |
| 9 | sources | The closed Deep dive after Practice. No page has a "How this was made" section since 2026-12-01; `scripts/check_site.py` refuses one (b1036b1d) |

## Question page

Section ids (`QUESTION`): `prompt req size arch model transform quality observe resilience scale practice sources` (`playbook/writing.md:54`).

| Order | Slot | Content |
|---|---|---|
| 1 | prompt | The curriculum title as h1, then the question as an interviewer asks it in one lead paragraph, meta line with the time box |
| 2 | req | The situation, then functional and non-functional lists, marked as assumed |
| 3 | size | Arithmetic from named inputs |
| 4 | arch | Production board; every arrow has its real writer |
| 5 | model, transform | Tables with grain and keys; the load step by step |
| 6 | quality, observe | Checks that catch a wrong load; the alert and its query |
| 7 | resilience | Rerun, backfill, late data, crash points, each with its mechanism |
| 8 | scale | What changes at 10x and 100x |
| 9 | practice | Follow-ups with worked answers |
| 10 | sources | The closed Deep dive after Practice, as on a concept page |

The interactive architecture board sits beside the simulator on question pages (`taste/taste.md:18`).

## Troubleshooting page

It uses the question route and ids (`playbook/writing.md:70-97`). When that file was written no troubleshooting page existed; all four (G2, G3, G8, I3) are now built on it.

Six h2 come before Practice: Symptom, Where it breaks, First look, Find the cause, Repair and prove, Stop it recurring (`playbook/writing.md:88-89`). Containment comes first inside the symptom section: stop the writer, mark the output provisional, keep retention. The board marks the failing part in the fail tone (`failing` in `site/src/content/arch/types.ts:16-17`). The stage walks the incident in order: symptom, hold, look, cause, repair, proof.

## Stage placement

From `playbook/ux-laws.md`, "Where things sit", approved by the owner on 2026-11-27:

- Order: the stage, the phase list, then the bar with the step controls and the step sentence directly under them (`site/src/components/page/lesson.tsx:43-63`).
- Only the bar sticks to the bottom, at every width. The phase list scrolls with the page.
- Nothing sticks on a screen under 32rem tall (`lesson.tsx:29-30`).
- "Next" never moves down while stepping. A stage that grows between steps reserves its tallest height (`walk.room`, `lesson.tsx:16`).
- One control row, in the stage frame's footer, on every page and both views (DL-06, `taste/decision-log.md:131`).

## Sources and Deep dive

The body carries no citation number and no external link. Sources live only in a closed Deep dive at the end, with at most 10 links (R1, W8). Code: `site/src/components/page/sources-deep-dive.ts`, `sources-list.tsx`. Test: `site/tests/e2e/ux-laws.spec.ts:411`.

Every claim still has a source. It lives in a source card quoting the official documentation (`official-docs-only` skill), and the page says less than the card, never more (W5). The page never says how the team knows something: no provenance or disclaimer line (TX-1), no file path or script name (TX-2).

## How a page explains itself

`playbook/writing.md` sets the voice for two readers.

| Rule | What it means on the page |
|---|---|
| W1 | Open with the problem in everyday words, a named actor and what goes wrong. No tool name in the first sentence |
| W2 | Explain the idea, then name it. Spell a term out at first use |
| W3 | One concrete example per idea, with real values from the capture |
| W4 | Short sentences. Each section opens with its answer in one sentence (SP-4) |
| W5 | Say less than the source card, never more |
| W6 | A safety promise shows its mechanism: how a duplicate is refused, what a crash does |
| W7 | Every number is captured or computed; an estimate says what it assumes |
| W8 | Nothing said twice at one width |
| W9 | The senior layer sits under its own h2: trade-offs, failures, scale, when not to use it, interview follow-ups |
| W11 | At most 7 h2 including Practice (HI-4) |

The beginner reads from the top and may stop at the senior headings. The senior reader skims the top and gets depth below (`playbook/writing.md:3-5`). The owner's own line on tone: plain, precise language from a senior data engineer's view, not childish (`ledger/2026-11-26/user-request-boards-ship.md`, S-3).

The concept shot above shows the pattern: "A dashboard that shows half of last night" opens with an operator, a time and a wrong number before any tool is named.

## Phone layout

![A question page at 390](figures/08-question-page-top-390.png)

- A phone gets its own composition, not the desk layout shrunk (SC-6). Each stage has a narrow composition (DL-27, `taste/decision-log.md:378`).
- Under 640 px only the home link, Menu and the section capsule stick, in 76 px or less. Continue, Next and the read count sit under them and scroll away. Titles wrap, never cut (`playbook/ux-laws.md`, "Phone header"; DL-SR2 at `taste/decision-log.md:953`).
- Boards stack their panels on a phone, a production board stacks its tiers, and a 3D block defaults to 2D when its labels would be too small ([module 06](06-diagrams.md)).
- Height limit: about 11,000 px at 390 with answers closed. Errors and replay, the exemplar, is 9,500 px. Second-order detail, long SQL and runbooks go behind `Reveal`; folding never drops a condition (W14). The limit is not met yet: `site/scripts/phone-height.mjs` measured 51 of 112 pages over it on 2026-12-01, and open item 4 brought five of them under (c0ef6c02; [12-open-items.md](12-open-items.md)).
- No sideways scroll or clipped content at 390 and 1440 (SC-1). Hit areas at least 24 x 24 px (FI-1).
