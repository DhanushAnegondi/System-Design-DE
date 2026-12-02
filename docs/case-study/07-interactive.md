# 07 Interactive sessions

Every page lets the reader drive the mechanism: step through a stage, switch a design variant, open a board, inspect a part, answer a practice question.
One small player runs every stage from a recorded trace, so the order of events on screen is the order the script captured.
Tests pin that order and the state at each step.

## The player all stages share

A stage plays a `Trace`: a list of steps, each with a phase, a title, a caption and the change it makes. The trace shape is `schema/trace.schema.json`, generated into types (`site/src/player/types.ts:1-2`).

- Events: play, pause, next, previous, reset, seek, speed and reduced motion (`types.ts:29-33`). The state machine is `site/src/player/machine.ts:26-59`.
- Each step has one primary move: `appear`, `swap`, `fill`, `unreference`, `vanish` or `check` (`types.ts:9`). Each move has a duration (`machine.ts:63-70`).
- Autoplay holds a step for its move plus reading time (PA-3, [module 05](05-ux-laws.md)). Under reduced motion the move takes no time and the step jumps to its settled pose.
- The stage opens on step 0, paused (HI-2). The step lives in the URL and survives a reload (ZE-1). Nothing moves at rest (SA-1).
- Keys: Space plays, arrows step, Esc closes (JA-1).

Stages get their data from committed capture scripts. Example: the circuit-breaker stage imports `@/generated/patterns/p04.json`, written by `scripts/capture_patterns.py p04`, and groups its ticks into the moments the walkthrough steps through (`site/src/components/stages/circuit-breaker/scenes.ts:1-12`). Other stages import from `@/generated/cdc/` and `@/generated/patterns/` the same way (stage `data.tsx` and `scenes.ts` files).

Rows that are not from a run carry a small "simulated" label and nothing else (TX-1, SC-7; `site/src/components/proto/readouts/simulated.tsx`).

## The kinds of interaction

### Concept stage walk

- **What the reader does.** Presses next, back, play, speed or reset in the bar under the stage, or picks a phase in the phase list (D-10, `taste/taste.md:71`).
- **What changes.** The stage moves to the step's state with one moving focus (SA-5). The step title and sentence under the controls change in the same frame (SA-4). They sit in a polite live region for screen readers (`site/src/components/page/lesson.tsx:33`).
- **Example route.** `/concepts/errors-and-replay/`, `/concepts/iceberg-one-commit/`.
- **Tie to data.** The trace is built in the stage's `scenes.ts` from a generated capture.
- **Tests.** Component tests assert the trace order and captions, for example `site/tests/component/catalogs.test.tsx:75-83` (8 steps, phases read, read, race, race, retry, retry, close, close) and `site/tests/component/batch-elt-warehouse.test.tsx:176-177`. `site/tests/e2e/stage-bar.spec.ts` checks the bar order and that "Next" never moves down while stepping. `autoplay-dwell.test.tsx` checks the hold time.

### Question walkthrough with design variants

- **What the reader does.** Switches the page from "Static" to "Interactive", picks a design variant in a row of pills ("naive load" or "idempotent load"), then plays or steps through. A second row jumps to a phase of the run ("Initial loads", "Rerun", "Backfill").
- **What changes.** The variant picks which recorded trace the one player replays; the phase row moves the player to the first step of that phase (`site/src/components/page/variant-scope.tsx:3-4`, `:11-21`). The chosen load is kept in the URL hash under `load` (`:23-25`), so a shared link opens on the same variant. Some question stages use the other form: the choice changes what the boxes show inside one trace and the step stays where it is.
- **The pill count.** The variant row is a `radiogroup`, which the HI-1 test counts (`site/tests/e2e/ux-laws.spec.ts:185-192`); at most 3 options are allowed. The hourly load has 2. A page in progress once shipped a row of 4 to its gate, and the gate's HI-1 check stopped it (development repo, `ledger/lessons.md`, 2026-11-30).
- **Example route.** `/questions/idempotent-hourly-orders-load/` (the shot below, step 2 of 10 of the naive load).
- **Tie to data.** Each variant names its trace. Every trace comes from its own capture or stated arithmetic.
- **Tests.** The same `StageBar` as concept pages (`playbook/ux-laws.md`, "Where things sit"), so `stage-bar.spec.ts` and the ux-laws specs apply. `site/tests/component/architecture-diagram.test.tsx` checks which nodes show for an hourly-load variant.

![The hourly-load question in Interactive mode at step 2 of 10, naive load selected](figures/07-question-stage-step3-1440.png)

### Static and interactive boards

- **What the reader does.** Toggles "Static" and "Interactive" above the board, moves through a deck of boards with tabs or Previous and Next, and opens a board large.
- **What changes.** The static view shows the reference-style boards (module 06). The interactive view is the stage walk. `BoardView` holds the pair (`site/src/components/boards/view.tsx:34`) and `BoardDeck` the deck (`deck.tsx:10`).
- **Tie to data.** Board panels print the same captured rows the stage replays.
- **Tests.** `site/tests/e2e/boards.spec.ts`, `iceberg-boards.spec.ts`, `hourly-boards.spec.ts`, plus the thread and text specs.

### Production board inspection

- **What the reader does.** Points at, focuses or taps a service.
- **What changes.** The node's `job` sentence appears (`site/src/content/arch/types.ts:12-13`). The board footer says "Point at or tap a service to read its job."
- **Tests.** `site/tests/e2e/arch-tiers.spec.ts`, `architecture.spec.ts`, the icon unit tests.

### 3D, eye level and 2D blocks

- **What the reader does.** Switches view, drags to orbit, hovers or taps a file to open its card.
- **What changes.** The camera only. The step and state are kept across views (`playbook/isometric.md`, section 4). Hovering an item opens its data card (`docs/component-inventory.md`, C9).
- **Example route.** `/concepts/iceberg-one-commit/`, `/concepts/delta-log-same-commit/`.
- **Tests.** `site/tests/e2e/delta.spec.ts` and `kafka.spec.ts`. The planned order spec reads `data-step` and `data-move` off the stage root, plays at 2x and compares with the trace, with a mutation check that swaps two steps (`playbook/isometric.md`, section 4). When that file was written no stage set `data-move` yet. Today the order proof is the component tests on `trace.steps`.

### Query lab and schema explorer

- **Query lab.** The reader runs SQL over a small bike-share dataset (`site/src/components/query-lab/query-lab.tsx`, `bike-share.ts`). Test: `site/tests/e2e/query-lab.spec.ts`.
- **Schema explorer.** The reader explores tables and keys. Edges are routed with an A-star search (`site/src/components/schema/route/astar.ts`). The owner asked for this to feel interactive and human, like a data-modeling atlas they had seen (owner request of 2026-11-26). Test: `site/tests/e2e/schema-explorer.spec.ts`.

### Practice

- **What the reader does.** Reads a time box and 3 to 5 concrete questions, thinks, then opens the answer.
- **What changes.** `Reveal` opens a closed answer under a "Show answer" label (`site/src/components/page/reveal.tsx:4`). Many stages compute the answer from their capture in a `PracticeAnswer` component, for example `site/src/components/stages/circuit-breaker/data.tsx:61`.
- **Rules.** Practice is the last content section (SP-2, PE-2). Each question poses a concrete case with a worked answer checked against its own edge cases (W10). Practice stands alone: never "as you saw in the simulation" (W12, `playbook/writing.md`).
- **Tests.** `ux-laws.spec.ts:256` for the position. W16: code a reader could copy is executed by a test from the page's own card text (`playbook/writing.md`).

## What is not interactive on purpose

- No idle tour or loop. Stages open paused (HI-2, `playbook/isometric.md`, section 1).
- No streak, nag or completion meter (ZE-2). No countdown (PA-2). The reading count in the header changes only when the reader moves on (HD-3).
- No control without data behind it (SC-4).
