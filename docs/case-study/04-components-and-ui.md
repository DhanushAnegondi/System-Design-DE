# 04 Components and UI

The site is built only from components ported out of the owner's own prototypes, each one proven on its own lab route before a page uses it.
One token file holds every colour, size, gap, radius and timing, and a lint keeps raw colours, gaps, radii and durations out of the rest of the code.
Light theme comes first. Dark is a second pass. A slop budget caps the AI-looking design habits a page may carry.

## The prototype-first rule

The owner supplied a folder of prototypes, `components/prototypes/`. They are HTML mockups: an Iceberg table drawn in 3D, an orders pipeline simulator, a sheet of 2D pipeline parts, three filled table-format diagrams, a table card, a scenario library and a simulation workspace (`docs/component-inventory.md`, prototype table).

The rule went through four steps.

| Date | What the owner said | What it became | Pointer |
|---|---|---|---|
| 2026-11-25 | Use the components in the folder, not the UI around them | Port the parts. Never copy a prototype's page shell | `taste/taste.md:21`, `docs/component-inventory.md` "Page-level UI to NOT copy" |
| 2026-11-25 | Keep 3D, 2D and eye level separate so one can be changed without rerunning a page | Component lab. Each component and each view gets its own route, ticket, tests and approval | `taste/taste.md:15`, decision D-11 at `taste/taste.md:70` |
| 2026-11-25 | Light UI, then dark UI | Light is the default and is finished first. Dark follows | `taste/taste.md:16`, D-12 at `taste/taste.md:69` |
| 2026-11-26 | Lab routes are for development only | The lab never ships with the public site | `CLAUDE.md`, "Component lab" mandate |

Two related calls shaped the port. The Iceberg block is the owner's own design, so all three of its views were ported as drawn rather than re-rendered by a new technique (D-17, `taste/taste.md:64`). The boxed scenario card from the prototypes was dropped for a borderless media-plus-caption card taken from a site the owner liked (D-14, `taste/taste.md:67`).

Where a prototype pixel value broke the token scale, the scale won. A 34 px pill became 32 px. Gaps of 18 and 7 became 16 and 8. Card radii of 14 and 22 became the nearest scale step (D-20 and D-22, `taste/taste.md:59-61`). Each of these was judged by the owner in the lab.

The law that holds this rule is DS-4: built from `components/prototypes/` per `docs/component-inventory.md`, not from the prototype page shells (`playbook/ux-laws.md`, design system table). Its sibling DS-5 holds light first.

## Component inventory

The left column names the prototype part where one exists (ids C1 to C20 are from `docs/component-inventory.md`). Paths are under `site/src/components/`.

| Component | What it does | Prototype source | Where |
|---|---|---|---|
| Table card | Rows before and after, sortable, beside any figure | C1 | `proto/tables/table-card.tsx` |
| Segmented control and pills | View toggles, variant pickers, density | C2, C20 | `proto/controls/segmented.tsx`, `proto/controls/pill-button.tsx` |
| Step controls | Reset, back, play, next, speed | C3 | `proto/controls/step-controls.tsx` |
| Iceberg block | One table drawn in 3D, eye level and 2D from one model | C9, C8 | `proto/iceberg/iceberg-block/` with `views/iso.ts`, `views/eye.ts`, `views/flat.ts` |
| Delta block | A commit log over storage files, flat and solid | C7 | `proto/delta/delta-block/flat.tsx`, `solid.tsx` |
| Flow stage | A source to a stage to a table, as a flow | C10, C5, C6 | `proto/stage/flow-stage.tsx` |
| Thread | Every connector, as a smooth curve with a small shared head | C6 guide lines | `proto/thread/thread.tsx`, `geometry.ts` |
| Inspect card | The card that opens on hover, focus or tap | C11 | `proto/cards/inspect-card.tsx` |
| Code block | SQL and JSON in one bordered style | C12 | `proto/cards/code-block.tsx`; on pages `page/data-blocks.tsx` (CodeCard) |
| Read-outs | Chips, the phase list, the one-line status, the "simulated" label | C15, C16 | `proto/readouts/chip.tsx`, `phase-list.tsx`, `readout-line.tsx`, `simulated.tsx` |
| Architecture diagram | Interactive board with variant toggles and inspect cards | none (owner request) | `proto/architecture/architecture-diagram.tsx`, `architecture-interactive.tsx` |
| Static boards | The reference-image style boards (see module 06) | the six reference images | `boards/primitives.tsx`, `boards/deck.tsx`, `boards/view.tsx` |
| Production board | The tiers board on every concept and question page | owner's tiers reference | `preview/production-board.tsx` |
| Lesson and stage bar | Stage, phase list, then the stuck control bar with the step sentence | C3, C16 | `page/lesson.tsx` |
| Variant scope | Picks which recorded trace a question stage replays | none | `page/variant-scope.tsx` |
| Reveal | A closed answer the reader opens | none | `page/reveal.tsx` |
| Header and menus | Section capsule, reading state, sidebar, phone menu | none (owner request) | `nav/section-nav.tsx`, `nav/reading-bar.tsx`, `nav/branched-menu.tsx`, `page/site-menu.tsx` |
| Icons | Official logos and curated role icons | none | `icons/brand-icon.tsx`, `icons/marks/`, `icons/topic-icon.tsx` |
| Charts | Charts with tooltips and loading sweeps | Bklit kit (D-03) | `charts/` |
| Query lab | A small SQL lab over a bike-share dataset | none | `query-lab/query-lab.tsx` |
| Schema explorer | Tables and keys with a routed edge layout | owner request for a modeling explorer | `schema/schema-explorer.tsx`, `schema/route/` |
| Stages | One folder per concept or question: trace, stage, boards, data | composes the above | `stages/<slug>/` |

The kit choices come from D-03: charts from Bklit, interface motion from Motion Primitives, links from skiper40 (`taste/taste.md:78`). Motion Primitives sits in `motion-primitives/text-effect.tsx`.

Two prototype parts are not ported. The Postgres cylinder (C4) has no built port yet (`playbook/isometric.md`, section 2 table). The interview workspace (C19) was markup only in the prototype and stays unbuilt.

## Fonts

Three families, loaded with `next/font/google` and self-hosted at build: two site-wide (`site/src/app/layout.tsx:2-18`) and one for the static boards only (`site/src/components/boards/primitives.tsx:8`).

| Family | Weights | Used for | Why |
|---|---|---|---|
| Bricolage Grotesque | 400, 500, 600 | Titles, names, body text | The grotesque voice of the prototypes IT, PC2 and SKT (`docs/component-inventory.md`, fonts table) |
| DM Mono | 400, 500 | Anything the system would print: file names, ids, row values, step labels | The mono voice of every dark and line prototype (same table) |
| IBM Plex Mono | 400, 600 | The static boards only | The reference images use a mono hand-drawn look; the owner approved it with the static boards (`ledger/2026-11-26/user-request-boards-ship.md`, S-1) |

The site-wide split follows the prototypes' "two type voices" (`taste/taste.md:41-42`). The prototypes used three font systems and never said which was canonical (`docs/component-inventory.md`, open question 4). The site took the pair the owner's own hairline sheet used and dropped Geist, Inter, Space Grotesk and JetBrains Mono.

The type scale sits in `site/src/styles/tokens.css:150-184`: display 48 px, h1 26 px, h2 20 px, body 15 px, with mono steps of 12, 11 and 10.5 px for data. Three type decisions are still proposals (`taste/decision-log.md:79-117`): a named 16 px size for article prose beside the 15 px component text (DL-01), data text in stages at 13 px, which waits on the owner (DL-02), and a lint that allows font sizes only from tokens (DL-03).

## Colour

`site/src/styles/tokens.css` is the only file with raw colour literals. `npm run lint:tokens` (`site/package.json:12`) enforces that, which is the machine half of DS-1.

One accent per page, chosen by the tool the page is about (`taste/taste.md:43-44`). It marks only live or just-written data (SA-2).

| Token | Light | Dark | Pointer |
|---|---|---|---|
| Ground | `#ffffff` | `#0b0b0d` | `tokens.css:21`, `:257` |
| Ink | `#232327` | `#f3f3f5` | `tokens.css:26`, `:263` |
| Accent, default and Iceberg | `#6D28D9` | `#b3a6ff` | `tokens.css:91`, `:309` |
| Accent, Delta | `#0F766E` | `#3fd9c4` | `tokens.css:105`, `:324` |
| Accent, Kafka and Postgres | `#2448C9` | `#3d6cf0` | `tokens.css:121`, `:342` |

The ground stays pure white (DL-21, `taste/decision-log.md:300`), as in the reference images. One grey family is used on screen (DL-18, `taste/decision-log.md:261`).

Architecture icons: official logos for named products, one colour per generic role (IC-1, IC-2; [module 06](06-diagrams.md), logos). Role colours are `tokens.css:56-68`.

The static boards have their own scaffold palette, taken from the reference images ([module 06](06-diagrams.md), how the static style was chosen).

## Spacing, radius and strokes

- Spacing is a 4-point scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px (`tokens.css:187-196`). DL-23 checks the rhythm on the rendered page, not only in code (`taste/decision-log.md:326`).
- Radius is one scale: 8, 12, 20, 28, 40 px and a pill (`tokens.css:199-204`).
- Pills are 32 px high (D-22). Every control's hit area is at least 24 x 24 px (DL-20, FI-1).
- Line first. Nodes are hairline outlines and fill is kept for what is live (`taste/taste.md:38-39`).

## Motion

- One signature curve, `cubic-bezier(.32,.72,0,1)` (`tokens.css:217`). It came from the prototypes, which all share it (`docs/component-inventory.md`, easing and durations).
- Durations are named clocks in `tokens.css:216-236`, mirrored in `site/src/lib/motion.ts` and kept equal by a unit test, `site/tests/unit/motion.test.ts`.
- Motion is only for state and interaction (DS-2). Nothing moves at rest, which a spec counts as zero animation frames over 2 s (SA-1, `site/tests/e2e/ux-laws.spec.ts:116`).
- Under `prefers-reduced-motion` every duration drops to 10 ms (`site/src/lib/motion.ts`), and the player gives a move zero time, so a step jumps to its settled pose (`site/src/player/machine.ts:77-79`).
- The LottieFiles `motion-design` skill was installed at the owner's request, but the project's own motion rules override its ambient layers and overshoot (D-19, `taste/taste.md:62`).

## The slop budget

The owner wrote a list of AI-looking design habits, `agent-skills/AVOID_AI_SLOP_DESIGN.md`. Section 2 lists "tells". Section 3 lists hard bans. The rule is DS-3: at most 2 tells per page and no hard ban (`playbook/ux-laws.md`, design system table).

It is checked by the design seat with the `unslop-design` skill, and the reviewer lists every tell used and why. There is no machine check for it.

A known tension sits in the prototypes themselves. They use the interpunct separator often, which is a tell. Where the dot is the system's own notation, such as a table name or a status line, it stays and counts toward the 2. Elsewhere it becomes a sentence (`taste/taste.md:49-51`).

Every design choice also goes into `taste/decision-log.md` with the default and two other options, checked by `taste/tools/check_decisions.py` (DS-7).
