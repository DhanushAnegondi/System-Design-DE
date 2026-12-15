# 02 Design system

> Decision D-17 (2026-11-25, user): the Iceberg block is ported from the user's own file with its 3D, eye level and
> 2D views, each developed separately (`docs/components/c9-iceberg-block.md`). There is no rendering arena and no
> WebGPU or hairline contender. Any mention of a C9 arena or vgpu in this file is superseded by this note.

Owner: planner B (design and frontend). Status: plan, not built. Run `sdde-2026-11-25-plan-b`.
Inputs: `docs/component-inventory.md` (cited as `INV:<line>`), `taste/taste.md` (`TASTE:<line>`),
`taste/sources.md` (`SRC:<line>`), `agent-skills/AVOID_AI_SLOP_DESIGN.md` (`SLOP:<line>`),
`ledger/reviewer-brief.md` (`RB:<line>`), `CLAUDE.md` (`CL:<line>`), screenshots in `results/prototypes/`.
Companion: `docs/plan/03-frontend-architecture.md` (cited as `FA`).

Rule for this file: every token value below is copied from the inventory with its line. Where the inventory has
no value, the entry says "to be measured" and names the prototype. Light is the default theme and is built first
(decision U-2, r4), so every light "to be measured" cell is on the critical path: ticket T-00 (06, Phase 0) measures
it from the light prototypes served on localhost, or derives it by one stated method, into
`results/sprint-1/run/light-tokens.json`, and T-01 writes those values; the design-reviewer judges them in the light
lab review and the user approves them in the lab (U-2a). Nothing about Iceberg or Postgres behaviour is
stated here; on-screen content comes from the captured trace and source cards.

---

## 1. Design principles (each a reviewer check)

| Id | Principle | Derived from | Check a reviewer runs |
|---|---|---|---|
| P1 | Line first; fill only for what is live, current or just written. | Hairline header "no fills but opaque plates, no glow, no shadow, no gradient, no filter" `INV:73`; fill set uses one bright highlight for the current item `INV:225`; PDF "everything at rest stays grey line" `INV:70` | In any screenshot, count filled shapes. Each must map to a state in the current trace step (current, write, read). Any fill at rest: FAIL. |
| P2 | One object owns the screen; facts sit beside it in a narrow panel. | IT stage plus side panel (`iceberg-table-inside-out.png`), `TASTE:27-29` | Main visual occupies the largest box on the page at 1440 px (area greater than any other block, see section 9). |
| P3 | Two type voices: grotesque for names and titles, mono for anything the system would print. | `INV:44`, `INV:83-86`, `TASTE:32-33` | Every file name, id, count, row value, step label and hint is in `--font-mono`. Prose and titles in `--font-sans`. No third family. |
| P4 | One accent per page, the tool's colour, used as that tool's fill. | `TASTE:34-35`, `CL:55`, SLOP hard ban 8 `SLOP:53` | Sample all non-neutral pixels on the page: they resolve to one hue family (the page's `data-tool`). |
| P5 | Wires are dashed until data moves along them; dashed also means removed or unreferenced. | OPS guides `2 5` `INV:74`; dashed removed edges `3 5` `INV:97`, `INV:229` | A dashed stroke on screen is either an idle guide (`--dash-guide`) or an unreferenced/removed item (`--dash-removed`); no decorative dashes. |
| P6 | No arrowheads in line diagrams; flow is carried by packets and layout. | `INV:229` | Zero `marker-end` in diagram SVG (SIM arrow glyphs are lab-only, C19). |
| P7 | Small legible data: few rows, few files, real-looking ids, all from a capture. | `TASTE:36`, `RB:13-14` | Every id or number on screen resolves to a path in `data/<case>/captured/` (RB-2). |
| P8 | Controls are small pills; the instruction is one plain sentence. | `INV:113`, `INV:118`, `TASTE:37-39`; IT hint "Hover the block to open it" | Pill height 32 (C20), one instruction sentence per visual, no multi-line tutorial copy. |
| P9 | Motion only for state and interaction; each move maps to a trace step. Amended 2026-12-14 (owner, load experience): a page's first paint may carry ONE short entrance (6.1 Enter), the home page may carry one finite animation that explains the course (6.1 Map assemble), and a client navigation cross-fades the main column (6.1 Route). Nothing else moves without a step or an interaction. | `CL:55`, `RB:18`, SLOP tell 19 `SLOP:35`; owner request 2026-12-14 (`.claude/audit-2026-12-14/LANE-MOTION.md`) | Every animation in the code has a `step`/`interaction` origin (FA section 4), or is one of the three first-paint or navigation moves above, each finished within its budget and absent under reduced motion; no scroll-triggered reveals; nothing runs at rest (SA-1). |
| P10 | Opaque plates, no shadow, no glow, no blur. | `INV:73`, `INV:97` | Grep built CSS for `box-shadow`, `filter:`, `backdrop-filter`: allowed only in C19 lab tokens (`INV:97` SIM exceptions). |
| P11 | Focus is a 1 px accent outline at 3 px offset on every control. | `INV:97` | Tab through each page; every focusable shows `outline:1px solid var(--accent); outline-offset:3px`. |
| P12 | Port the component, not the page shell. | `INV:210-219`, `TASTE:12` | No element in the built pages matches a shell listed in `INV:210-219` (brand bar `orders ingestion`, `DE Design Lab` header, `option e` poster, artboard frames). |

---

## 2. Token system

### 2.1 Consolidation rule

Nine prototype themes (`INV:46-77`) collapse into one set:
- Neutral scaffold (ground, ink, line tiers, muted) comes from the OPS/PC2 hairline set, the only one shipping both
  light and dark values under one token names (`INV:73`).
- Tool accents and their ramps come from the fill set: ICE violet (`INV:55`), DLT teal (`INV:58`), PGN navy (`INV:61`).
- Light-mode accents come from SIM's accent options (`INV:77`), which give a navy, teal and violet for white ground.
- State semantics (write, read, current, unreferenced) come from the IT legend (`INV:50-51`, C17).
- The design-lab tokens (SCN/SIM) were removed with user rule R-10 (2026-11-26).
- Not adopted as tokens: SKT graphite ground and 1.8 stroke (`INV:67`) and PDF signal values (`INV:69-70`), because
  both are style-option posters (`INV:217`, `INV:236`). Their idea (one signal colour for moving data) is kept as P1.

### 2.2 Colour: neutral scaffold

| Token | Dark | Light | Source | Disagreement and resolution |
|---|---|---|---|---|
| `--ground` | `#0b0b0d` | `#ffffff` | OPS `--plate` `INV:73`; dark ground shared by IT/ICE/DLT/PGN/TC `INV:46` | Light grounds disagree: OPS `#ffffff`, SCN/SIM `#F4F5F7` `INV:77`, PDF approx `#f4f5f9` `INV:70`, astapable `rgb(251,251,251)` `SRC:24`. Resolution: `#ffffff`, because OPS draws opaque plates in ground colour and a tinted ground would show plate edges; also keeps clear of SLOP tell 4 (`SLOP:20`). |
| `--plate` | `#0b0b0d` | `#ffffff` | `INV:73` | Same as ground by design (opaque plates hide wires behind solids). |
| `--ink` (hi) | `#f3f3f5` | `#232327` | OPS `--hi` `INV:73` | Dark inks disagree: IT `#f1effa`, ICE `#f0eefa`, DLT `#eef2f1`, PGN `#f2f2f2`, TC `#f2f2f4` (`INV:50,55,58,61,64`). The violet/teal tints are tool-tinted variants. Resolution: neutral `#f3f3f5`; tool tint is carried by the accent only (P4). |
| `--edge` | `#6f6f78` | `#a4a4ac` | `INV:73` | IT button hover border `#5a537c` `INV:51` is violet-tinted; replaced by `--edge` or accent-ramp on Iceberg pages. |
| `--mid` | `#46464d` | `#c3c3c9` | `INV:73` | - |
| `--lo` | `#2b2b30` | `#e0e0e4` | `INV:73` | Panel borders disagree: TC `#24252b`, IT `#24232c`, ICE table `#2c2a39`, DLT `#2a3231` (`INV:48,50,55,58`). Resolution: `--lo` for all panel and table borders. |
| `--divider` | `#1d1e24` | `#e0e0e4` | TC row divider `INV:64`; light = `--lo` per PC2 row separators `INV:130` | IT `#1f1e27`, ICE `#201e2a`, DLT `#1e2423` (`INV:51,55,58`). Resolution: TC value; light `#e0e0e4` confirmed by T-00 (measured, PC2 `#dt` row divider, `light-tokens.json`). |
| `--row-hover` | `#16171d` | `rgba(224,224,228,0.55)` (on white `#eeeef0`, 1.16:1, non-text; T-00 measured, PC2 `.tbl tbody tr:hover td`, `light-tokens.json`) | TC `INV:64` | SKT `#3a3a3e` `INV:67` not adopted (graphite ground). |
| `--muted` | `#8e8e97` | `#6b6b73` | OPS `--mute` `INV:73` | IT/ICE `#8f8ba3`, DLT `#8b9694`, PGN `#8a8f9c`, TC `#7d808b` (`INV:50,55,58,61,64`). Resolution: OPS neutral. |
| `--faint` | `#5e5a74` | `#a4a4ac` (2.48:1, non-text; T-00 measured, OPS idle phase marker `.steps li::before`, `light-tokens.json`) | IT `--faint` `INV:50` | Contrast of `#5e5a74` on `#0b0b0d` is below 4.5:1; allowed for non-text marks only (expired rows strike, idle dots). ICE layer label `#6f6a86` `INV:55` is also below 4.5:1 at 10.5 px: use `--muted` for any text. |

### 2.3 Colour: per-tool accent

Set by `data-tool` on the page root (FA section 6). One accent per page: the page's subject tool (Iceberg violet on
both slice-1 pages). Other tools drawn on the page use neutral ink: the Postgres node (C4) on the question page is
drawn in the `--ink`/`--mid`/`--lo` tiers, not navy. The Postgres columns below are kept for a future
Postgres-subject page. Q-8 stays open for the user as "default applied, say if you want per-tool accents".

| Token | Iceberg (violet) dark | Delta (teal) dark | Postgres (navy) dark | Source |
|---|---|---|---|---|
| `--accent` (write, pressed, focus) | `#b3a6ff` | `#3fd9c4` | `#3d6cf0` | IT `--write` / ICE `HI` `INV:50,55`; DLT `HI` `INV:58`; PGN newest `INV:61` |
| `--accent-strong` (current) | `#8b7ff0` | to be measured (`DLT`, cur stroke `#9af0e4` is a stroke, not a fill) | to be measured (`PGN`) | IT `cur` top `INV:52` |
| `--accent-soft` (pressed text on accent) | `#140f2e` | `#062320` | to be measured (`PGN`) | `INV:55`, `INV:58` |
| `--accent-fresh` (stroke of a just-written file) | `#cfc6ff` | `#7fe6d8` | `#b8ccff` | ICE fresh `INV:55`; DLT fresh `INV:58`; PGN newest edge `INV:61` |
| `--accent-ramp-1..4` (filled bands, oldest to newest) | `#2a2250 #332a66 #3d337d #473c93` | `#0e3a37 #114943 #155950 #196a5f` (first four of seven) | `#0f1d4a #13245a #172c6b #1b357d` (first four of eight) | `INV:55`, `INV:58`, `INV:61` |
| `--accent-dim` (outside selected version) | `#27253a` | `#262c2b` | to be measured (`PGN`) | `INV:55`, `INV:58` |
| `--focus` | `#b3a6ff` | `#5fd9c9` | `#8fb0ff` | `INV:55`, `INV:58`, `INV:61` |

| Token | Iceberg light | Delta light | Postgres light | Source |
|---|---|---|---|---|
| `--accent` | `#6D28D9` | `#0F766E` | `#2448C9` | SIM accent options `INV:77` |
| `--accent-strong` | `#8348df` (5.31:1) | `#338a83` (4.11:1, not for text) | `#4463d1` (5.31:1) | T-00 derived (share transfer, `light-tokens.json`); all non-text |
| `--accent-fresh` | `#45198a` (11.94:1) | `#0a4f49` (9.43:1) | `#0d1a48` (16.69:1) | T-00 derived, `light-tokens.json`; non-text |
| `--accent-ramp-1..4` | `#decff6 #d3bff4 #c8aef1 #bd9eee` | `#cae0df #b9d7d5 #a7cdca #93c1be` | `#c8d1f2 #b9c4ee #a8b6ea #96a8e5` | T-00 derived, `light-tokens.json`; non-text, all below 3:1 on `#ffffff` |
| `--accent-soft` (text on accent) | `= --ground` `#ffffff` (7.10:1 on `#6D28D9`) | `#ffffff` (5.47:1 on `#0F766E`) | `#ffffff` (7.38:1 on `#2448C9`) | Rule L-alias: alias `--ground`. Provisional until the user approves them in the lab (U-2a) |
| `--accent-dim` (outside selected version) | `#e5d9f8` (t=0.177, 1.35:1) | `#d5e7e6` (t=0.174, 1.28:1) | pending its dark value | Rule L-share: T-00 ramp method on the dark value. Non-text. Provisional until the user approves them in the lab (U-2a) |
| `--focus` | `= --accent` `#6D28D9` (7.10:1 on `#ffffff`) | `#0F766E` (5.47:1) | `#2448C9` (7.38:1) | Rule L-alias: alias `--accent`; each clears 3:1 for a 1 px outline. Provisional until the user approves them in the lab (U-2a) |
| `--accent-tint` | `#F1EEFC` (from chip "Design from scratch" `INV:77`) | `#ecf4f4` (T-00 derived, 1.12:1, `light-tokens.json`) | `#EEF2FD` `INV:77` | `INV:77` |

Light rules for tokens no prototype measures (contrast from T-00's `site/scripts/contrast.mjs`, WCAG 2.x, on
`#ffffff` unless stated):
- L-alias: the light value is an existing light token (`--ground`, `--accent`, `--ink`, `--faint`).
- L-share: T-00's share transfer. `t` = share of the dark value on dark ground `#0b0b0d` to dark accent; light value
  = `#ffffff + t * (light accent - #ffffff)`. A dark value past the accent (`t > 1`) uses T-00's fresh method
  instead: `t` on dark accent to `#ffffff`, light value = `light accent + t * (#000000 - light accent)`.
- L-alpha: the dark rgba keeps its alpha; its colour becomes the light value of the token it was taken from.
- Every value from these rules is provisional until the user approves them in the lab (U-2a).

Disagreements:
- DLT focus `#5fd9c9` versus DLT HI `#3fd9c4`; PGN focus `#8fb0ff` versus newest `#3d6cf0` (`INV:58,61`). Resolution:
  keep a separate `--focus` token per tool because `#3d6cf0` on `#0b0b0d` is low contrast for a 1 px outline; the
  prototypes made the same choice.
- `#3d6cf0` is both TC's default accent and PGN newest band (`INV:64`, `INV:242`). Resolution: it is the Postgres
  accent; TC takes the page accent through its `accent` prop (`INV:64`), so on an Iceberg page TC uses `#b3a6ff`.
- Teal appears twice with different meaning: IT `--read #8fe8d2` (`INV:50`) and Delta's accent (`INV:58`). See 2.4.

### 2.4 Colour: state semantics

| State | Token | Iceberg page value | Source | Notes |
|---|---|---|---|---|
| write (being written now) | `--state-write` | dark `= --accent` `#b3a6ff`; light `= --accent` `#6D28D9` (L-alias); light 3D (L-share, all past the accent so fresh method) top `#1c0a37` / side `#6525c9` / stroke `#000000` | IT `--write` `INV:50`; IT 3D `write` top `#ece8ff`/side `#b8adff`/stroke `#ffffff` `INV:52` | 3D faces use the IT triple. Light provisional until the user approves them in the lab (U-2a). |
| read (being read now) | `--state-read` | Option A (proposed): `= --ink` `#f3f3f5`, light `= --ink` `#232327` (L-alias). Option B: `#8fe8d2` verbatim from IT, no light value (it would need a taste choice; follows O-1). Light 3D read triple follows O-1. | IT `--read` `INV:50`; IT 3D `read` `#a9f1de/#5cc4aa/#e6fff8` `INV:52` | Two best options. A wins: B puts a second hue on the page and that hue is Delta's accent, so it breaks P4 and confuses tool identity. A keeps IT's four-state legend (read stays distinct from write by hue versus lightness). This changes IT's look; listed for the user at the Fable design gate (open question O-1). |
| current (the snapshot/version in force) | `--state-current` | dark `= --accent-strong` `#8b7ff0`; light `= --accent-strong` `#8348df` (L-alias); light 3D (L-share) top `#8348df` / side `#9968e4` / stroke `#3e177c` (fresh method) | IT legend `current`, 3D `cur #8b7ff0/#6c60d4/#d4ccff` `INV:52` | ICE uses `#b3a6ff` for its `cur` pill (`INV:55`). Resolution: in ICE the pill state `cur` maps to write when the item was just written in this step, else to current. Light provisional until the user approves them in the lab (U-2a). |
| normal (live, not involved) | `--state-normal` | 3D `#463d8f/#3c3480/#6e66b4`, light 3D (L-share) `#bea0ee/#c7adf0/#a175e7`; flat = `--accent-ramp` (light in 2.3) | `INV:52`, `INV:55` | Light 3D non-text. L-share keeps lightness share, not hue: the dark triple sits 17-33 of 441 sRGB units off the violet segment. Light provisional until the user approves them in the lab (U-2a). |
| unreferenced (no longer referenced, dead, tombstone) | `--state-dead` | stroke `#3e3a52`, dash `--dash-removed`; 3D `#16132b/#1a1632/#6a6390`. Light (L-share): stroke `#d4c0f4` (t=0.294, 1.66:1), dash `--dash-removed`; 3D `#f1ebfb/#eee5fa/#ae88ea` (edge 2.80:1) | ICE dead `INV:55`; IT legend dashed `#6a6390` `INV:51`, 3D `dead` `INV:52` | DLT tomb `#3a4342` `INV:58` for Delta. Light values are non-text and below 3:1: the dash carries the state, not the colour. Light provisional until the user approves them in the lab (U-2a). |
| idle kind dot | `--state-idle` | `#5e5a74`; light `= --faint` `#a4a4ac` (L-alias: dark idle equals dark `--faint`; 2.48:1, non-text) | IT kind dots `INV:51` | `maint #c9c6d6` `INV:51` maps to `--muted` on non-Iceberg pages. Light provisional until the user approves them in the lab (U-2a). |
| row current / changed (tables) | `--row-current`, `--row-changed` | `rgba(179,166,255,.1)`, read option A: `rgba(243,243,245,.06)` (to be checked). Light (L-alpha): `rgba(109,40,217,.1)` (on white `#f0eafb`; `--ink` 13.32:1, `--muted` 4.49:1), option A `rgba(35,35,39,.06)` (on white `#f2f2f2`; `--ink` 13.99:1, `--muted` 4.72:1) | `INV:51` | Changed row in IT uses read teal `.08`; follows the O-1 choice. Text on a light current row uses `--ink`: `--muted` is below 4.5:1. Light provisional until the user approves them in the lab (U-2a). |
| row selected / newest (C1) | `--row-selected`, `--row-newest` | accent at `.22`, accent at `.08`. Light (L-alpha): `rgba(109,40,217,.22)` (on white `#dfd0f7`; `--ink` 10.81:1, `--muted` 3.65:1), `rgba(109,40,217,.08)` (on white `#f3eefc`; `--ink` 13.75:1, `--muted` 4.64:1) | TC `INV:64` | Text on a light selected row uses `--ink`: `--muted` is below 4.5:1. Light provisional until the user approves them in the lab (U-2a). |

Status colours (C1 status pill, lab badges):

| Token | Dark [text, border] | Light (lab) [bg, text] | Source |
|---|---|---|---|
| `--status-ok` | `#9fd8b4`, `#264233` | `#ECF8F0`, `#166534` | TC paid `INV:64`; SIM pass `INV:77` |
| `--status-warn` | `#e8c77d`, `#4a3d22` | `#FFF4EC`, `#9A3412` (border `#F5C9A8`) | TC pending; SIM warn |
| `--status-neutral` | `#9a9eaa`, `#2c2e36` | `#F4F5F7`, `#374151` | TC refunded; SIM neutral chip |
| `--status-fail` | to be measured (no dark fail in TC) | `#FEF1F0`, `#B42318` | SIM fail `INV:77` |

These are not accents: they appear only inside a status pill or badge (C1 status column, C19 validator), never as
fills in a diagram. Reviewer check under P4: status hues confined to pills.

### 2.5 Type

| Token | Value | Source | Disagreement and resolution |
|---|---|---|---|
| `--font-sans` | `'Bricolage Grotesque', system-ui, -apple-system, 'Segoe UI', sans-serif` (400, 500, 600) | `INV:44`, `INV:39` | Three systems disagree (`INV:237`): Geist (OPS), Bricolage + DM Mono (IT, PC2, SKT), Inter + Space Grotesk + JetBrains Mono (SCN, SIM). Resolution: Bricolage + DM Mono, because PC2 records it as the user's own choice ("the owner's touch ... warmer type pair", `INV:237`), and it covers the most prototypes. Alternative: Inter for the lab register (keeps SCN/SIM verbatim). Lost because two sans families on one site would read as two products; reopen only if the user picks two registers and wants the lab verbatim (O-2). |
| `--font-mono` | `'DM Mono', ui-monospace, 'SF Mono', Menlo, monospace` (400, 500) | `INV:44` | Geist Mono (OPS) and JetBrains Mono (SIM) replaced. |
| `--num` | `font-variant-numeric: tabular-nums` | TC `INV:80` | Applied to every numeric column and readout. |

Type scale (px). Consolidated from `INV:80-88`. Each step lists the prototype sizes it absorbs.

| Token | Size / line-height / weight / tracking | Family | Used for | Absorbs |
|---|---|---|---|---|
| `--t-display` | 48 / 1 / 600 / -0.03em | sans | Not used in slice 1 (poster size) | SKT h1 48 `INV:86` |
| `--t-h1` | 26 / 1.15 / 600 / -0.02em | sans | Page title | IT h1 26 `INV:83`; SCN h1 32 `INV:87` dropped |
| `--t-h2` | 20 / 1.2 / 600 / -0.01em | sans | Panel title, card title, readout title | IT `#title` 20, TC/ICE/PGN title 20 `INV:80-83` |
| `--t-name` | 17 / 1.2 / 600 / -0.01em | sans | Node name under a drawing, listing card title | PC2 header 17, SCN card title 17, SKT node name 19 `INV:85-87` |
| `--t-body` | 15 / 1.55 / 400 | sans | MDX prose | SIM panel h2 15 `INV:88`; SKT lede 17 `INV:86`. To be measured on the concept page for 65-75ch line length. |
| `--t-card-title` | 13 / 1.3 / 600 | sans | Hover card title | IT/PC2 card title 13 `INV:83,85` |
| `--t-mono-md` | 12 / 1.6 / 400 | mono | Buttons, tables, JSON/SQL, sub lines | IT buttons 12, OPS buttons 12, ICE table 12, SKT JSON 12.5, TC table 12.5 `INV:80-86` |
| `--t-mono-sm` | 11 / 1.55 / 400 | mono | Chips, th, section labels, captions, pre in cards | IT chips 11, h2 11 `.06em`, PC2 caption 11, TC th 11 `INV:80-85` |
| `--t-mono-xs` | 10.5 / 1.5 / 400 / 0.06em lowercase | mono | Layer labels in SVG, th in hover cards | ICE layer labels 10.5, IT th 10.5, OPS caption 10.5 `INV:81-84` |

Disagreement: 11.5 (IT table, SQL `INV:83`), 12.5 (TC, SKT `INV:80,86`), 9 and 9.5 (OPS `INV:84`). Resolution:
round 11.5 to 12 and 12.5 to 12; 9/9.5 are OPS stage text scaled by `--c` (0.9 to 1.2, `INV:84`), kept only inside
the C10 stage as `calc(var(--t-mono-xs) * var(--c))`. Th casing disagrees: OPS uppercase `.08em` (`INV:84`), PC2
lowercase `.06em` (`INV:85`). Resolution: lowercase `.06em`; uppercase small caps are SLOP tell 3 territory.

### 2.6 Spacing (4-point)

Scale (SLOP hard ban 9, `SLOP:54`): `--s-1 4`, `--s-2 8`, `--s-3 12`, `--s-4 16`, `--s-5 20`, `--s-6 24`, `--s-8 32`,
`--s-10 40`, `--s-12 48`, `--s-16 64`. (20 and 40 are on the 4-point grid and appear in prototypes; added to the
ban list's eight.)

Off-grid prototype values (`INV:91`) and their mapping:

| Prototype value | Where | Maps to |
|---|---|---|
| 6, 10, 14, 18, 22 gaps | flex gaps `INV:91` | 8, 12, 16, 16 or 20 (by measured visual parity), 24 |
| 18 card padding | SCN/SIM `INV:91` | 16 (lab cards) |
| `30 28 24` | TC padding | `32 28 24` → `32 24 24` |
| `34 40 32` | ICE/DLT padding | `32 40 32` |
| `40 44 36` | PGN padding | `40 40 36` → `40 40 40` |
| `16 16 14` | PC2 cell | `16 16 16` |
| 14 | PC2 table cell x | 16 |
| row 30 | ICE/DLT/IT | 32 (PC2 `--row:32` `INV:85`) |
| row 40/48/56 | TC densities | kept |

Page widths: content max 1200 (OPS stage `min(100%,1200px)` `INV:91`), wide layouts max 1400 (IT `.app` `INV:91`),
prose measure 680. Grid: 12 columns, gutter 24 at 1440; 4 columns, gutter 16, side margin 16 at 390.

### 2.7 Radius (one scale)

| Token | Value | Absorbs (`INV:94`) | Used by |
|---|---|---|---|
| `--r-xs` | 8 | SCN/SIM buttons, inputs 8; drag chips 6; tags 4 | Lab register only (C18, C19, lab C20) |
| `--r-sm` | 12 | SCN/SIM cards 12, inner 10; IT/OPS pre 14, IT sql 16 | Code blocks inside cards, lab cards |
| `--r-md` | 20 | table wrappers 20; hover cards 22/24; pre blocks 18 | C11, table wrappers, standalone C12 |
| `--r-lg` | 28 | PC2 cell 28; TC table wrapper 26; SKT cards 26; SVG table rects 28-30 | Component cells, C13, C14, SVG table nodes |
| `--r-xl` | 40 | outer cards 40; IT stage/panel 36 | Stage card, facts panel, C1 outer card |
| `--r-pill` | 999 | all pills and buttons in dark/hairline set | C2, C3, C15, C20 |

Nesting rule (checkable): inner radius = outer radius minus padding, rounded to the scale. Stage `--r-xl 40` with
padding 20 holds a `--r-md 20` card. SVG geometry uses the same values: API `rx 40` (from 38-42), table `rx 28`,
data file block `rx 20` (from 18), packets and Iceberg pills `rx = h/2`. Band `rx 5.5` (`INV:228`) is a drawn
detail inside a block and is exempt (stated exemption, not a scale step).

Open: whether the 40 px outer card is a component or only the artboard frame (`INV:218`). Plan: the stage and the
facts panel use it (IT does, `INV:94`); nothing else gets an outer card.

### 2.8 Strokes and hairlines

| Token | Value | Source | Notes |
|---|---|---|---|
| `--border` | 1px | all CSS borders `INV:97` | - |
| `--stroke-hair` | 0.9, `vector-effect:non-scaling-stroke`, round caps/joins | OPS/PC2 `INV:97`, `INV:224` | All line drawings (C4-C6, C10). |
| `--stroke-fill` | 1 | ICE/DLT/PGN/IT slabs `INV:97` | Fill-set diagrams (C7-C9). Disagreement with 0.9: kept as two tokens because fill-set shapes are filled and 0.9 vanishes against fill at 1x DPR (to be measured on `dc-apache-iceberg-glacier-fill.png`). |
| `--stroke-live` | 1.6 | IT connector `INV:97` | Connector while drawing (write/read). 1.4 merged into 1.6. |
| `--stroke-icon` | 1.2 | `INV:97` | Glyphs. |
| `--dash-guide` | `2 5` | OPS/PC2 `INV:97` | Idle wire, empty slot, ghost, checkpoint. |
| `--dash-removed` | `3 5` | ICE/DLT `INV:97` | Removed, deleted, unreferenced. IT `3 4` and SKT `3 6` merged here. |
| `--focus-ring` | `outline:1px solid var(--focus); outline-offset:3px` | `INV:97` | Every control. |

SKT 1.8 stroke not adopted (poster option, `INV:236`).

### 2.9 Motion tokens

| Token | Value | Source |
|---|---|---|
| `--ease-hl` | `cubic-bezier(.32,.72,0,1)` | signature curve, all prototypes `INV:100` |
| `--ease-in` | gsap `power2.in` (vanish) | IT `INV:160`. CSS equivalent to be measured by overlaying gsap's curve in Phase 1; do not hand-pick. |
| `--ease-out` | gsap `power2.out` (paint) | IT `INV:160`, same note |
| `--ease-inout` | gsap `power2.inOut` (connector draw) | IT `INV:160`, same note |
| `--spring-lift` | stiffness 100, damping 18, mass 1, max 14 px | OPS `a = 100*(target-x) - 18*v` `INV:100` |
| `--d-fast` | 260 ms | hover/colour `INV:100` |
| `--d-card-in` / `--d-card-out` | 300 / 200 ms | IT hover card `INV:100`. OPS uses 400 / 260 (`INV:100`). Resolution: IT values; shorter exit than entry, and the card is a reading aid. |
| `--d-rise` | 280 ms | One item of a page's entrance (6.1 Enter). Owner brief 2026-12-14: 240 to 300 ms an item, 450 ms in all; 280 is the longest that fits five items at `--stagger-row`. |
| `--d-paint` | 350 ms | IT paint `INV:160` |
| `--d-fade` | 500 ms | ICE/DLT/PGN fill/stroke `INV:100` |
| `--d-vanish` | 550 ms | IT vanish, connector draw `INV:160` |
| `--d-enter` | 700 ms | IT appear, OPS plate enter, PGN surface `INV:100,133,160` |
| `--d-camera` | 900 ms | IT explode `INV:100` |
| `--d-view` | 1000 ms | IT view switch `INV:100` |
| `--d-travel` | 950 ms (event), 1050 ms (batch), 1150 ms (ghost) | OPS packet fly, ghost glide `INV:100,133,139` |
| `--d-scan-step` / `--d-scan-hold` | 250 ms per level, 650 ms pitch, 1400 ms hold | IT read pass `INV:160` |
| `--stagger-row` | 40 to 50 ms | OPS rows `i*.04`, `.25+i*.05` `INV:133` |
| `--d-rm` | 10 ms | IT/OPS reduced-motion `.01` `INV:100` |

SKT `glide 2.8s infinite` (`INV:100`) is an ambient loop with no state: not adopted (P9).

Sections 2.5-2.9 hold no colour: each token's light value equals its dark value (the one value shown). `--focus-ring`
takes its colour from `--focus` (2.3).

---

## 3. Light and dark handling

- Two independent attributes on `<html>`: `data-theme="light|dark"` (colour mode) and `data-register="explainer"`
  (the one register since R-10). `data-tool="iceberg|delta|postgres"` on the page root sets the accent.
- Default: light (decision U-2, r4; closes taste question 2 and Q-2). The theme script resolves `data-theme` in this
  order: the viewer's stored choice (theme pill, C3 variant, `INV:118`, stored in `localStorage`, wrapped in
  try/catch), then `light` (also the server-rendered value before the script runs). `prefers-color-scheme` is not
  read until gate U-2b approves dark; ticket P5-T then inserts it between the stored choice and `light`. OPS
  shows the pattern: media query or `data-theme="dark"` (`INV:73`). 03 section 6.1 uses the same order.
- Order of work: every component view is built, reviewed and user-approved in light first (Phase 2, gate U-2a), both
  pages in light next (Phases 3-4); dark is a second pass with its own ticket per lab id (Phase 5, gate U-2b).
- Explainer components were drawn dark first (IT, ICE, DLT, PGN, TC have no light values). Their light version takes
  its geometry from the dark prototype and its colour from the light hairline token set (OPS/PC2 light values in 2.2
  plus the T-00 measured or derived values in 2.2-2.4); the design-reviewer judges it and the user approves it in the
  lab (06, Component lab, parity references). No fill-set component (C8, C9) renders inside a dark plate on a light
  page: that earlier workaround is withdrawn.
- Register: every page uses `data-register="explainer"` in light and in dark. The design-lab register was removed (R-10);
  C19 was dropped with it (10).

---

## 4. Component specs (C1-C20)

Conventions for every component:
- Props are TypeScript-like; `TraceBinding` is `{ playerId: string; select: (s: SimState) => T }` (FA section 3).
- "Parity" names the screenshot in `results/prototypes/` a design reviewer compares against at the same viewport.
- Reduced motion (RM): every duration becomes `--d-rm`, state still changes, no travel; see section 6.
- Slice 1 = needed by the concept page (CP), question page (QP) or index (IX).

### C1 Table card (slice 1: CP snapshots, entries and time-travel tables; base of the C14 preset used on QP)

| Field | Spec |
|---|---|
| Purpose | Show a small table's rows as of the current step, with the newest row marked. |
| Anatomy | Outer card `--r-xl` (only when standalone) → header [title `--t-h2` mono per TC, kind pill C15, meta line, density C2(a)] → table wrapper `--r-lg` → thead sortable buttons, tbody, tfoot [count, sum] → footer line [selection, sort state]. `INV:105` |
| Props | `{ title: string; kind?: string; meta?: string; columns: Column[]; rows: Row[]; newestKey?: string; selectable?: boolean; density?: 'cond'\|'reg'\|'rel'; sum?: { column: string }; caption?: string }` with `Column = { key: string; label: string; align: 'left'\|'right'; kind: 'id'\|'text'\|'number'\|'status'\|'time' }` |
| States | default, row hover `--row-hover`, row selected accent .22, newest accent .08 with accent id, sorted column (arrow opacity 1, rotated when descending), density cond/reg/rel (40/48/56). `INV:107` |
| Interactions | Header click sorts (same column toggles; new column ascending `INV:107`); row click toggles selection; density buttons set row height. |
| Motion | Row height `--d-fast`+40 ms (TC `.3s`) `--ease-hl`; row bg `--d-fast`; arrow rotate `--d-fast`. New row from a trace step: enters with `opacity 0, y -6 → 0`, 400 ms (OPS `INV:174`), stagger `--stagger-row`. |
| Accessibility | Native `<table>`; header buttons inside `<th>` with `aria-sort`; rows selectable via `<button>` in first cell or `aria-selected` with roving tabindex; numbers `--num`; caption as `<caption>`. RM: no row-enter motion. |
| Trace data | `rows` from `state.rows[table]` (the table name is the MDX prop); `newestKey` derived from `step.diff.rows`: the `key` of the last `RowChange` with `op: insert` for that table this step. |
| Source | `TC:32-86`, `PC2:327-351,361-388` |
| Parity | `dc-table-card.png` (header, density control, footer; body blank there, see `INV:28`) and `dc-e-line-sketchbook.png` table for filled rows. Filled TC screenshot over http is open question `INV:234`. |

### C2 Segmented control (slice 1: CP view switch, snapshot switch; QP naive vs idempotent toggle; density in C1)

| Field | Spec |
|---|---|
| Purpose | Choose one of a few views or versions. |
| Anatomy | Variants (a) icon segment in a pill border, (b) text segment, (c) separate outlined pills with accent fill when pressed (ICE s1/s2/s3), (d) IT view buttons with separator and a toggle. `INV:113` |
| Props | `{ label: string; options: { value: string; label: string; icon?: IconName }[]; value: string; onChange(v): void; variant: 'icon'\|'text'\|'pills'\|'view'; size?: 28\|32\|34 }` |
| States | default, hover (border to `--edge`), pressed (`aria-pressed` or `aria-checked`; pills variant: bg `--accent`, text `--accent-soft`), focus-visible `--focus-ring`, disabled opacity .35 (`INV:114`). |
| Interactions | Click/tap; arrow keys move within the group. |
| Motion | colour/bg `--d-fast` `--ease-hl`. No sliding indicator (prototypes have none). |
| Accessibility | `role="radiogroup"` with `role="radio"` items for exclusive choice (views, snapshots); `aria-pressed` toggle for `keep open`. Left/Right arrows, Home/End. |
| Trace data | Snapshot variant: options are the snapshot ids derived from `FileChange.snapshot` of the entries in `state.files`, in order of first appearance; selecting seeks the player to the step whose diff first wrote that snapshot (FA 3.6). |
| Source | `TC:43-47`, `PC2:72-76,229-234,333-337`, `ICE:31-33`, `DLT:31-33`, `IT:110-117` |
| Parity | `iceberg-table-inside-out.png` bottom bar; `dc-apache-iceberg-glacier-fill.png` s1/s2/s3. |

### C3 Step controls (slice 1: CP, QP)

| Field | Spec |
|---|---|
| Purpose | Drive the trace player. |
| Anatomy | Row of 32 px pill buttons: reset, back, play/pause, next, speed `1×`/`2×`; optional theme pill (page-level, not inside the player). OPS has pause, speed, theme only (`INV:118-120`). Back, next and reset are an extension required by fixed decision 4, drawn in the same pill style; this is a component extension, not a new look (log as a taste.md decision before build). |
| Props | `{ playerId: string; showSpeed?: boolean; speeds?: [1, 2] }` |
| States | Per player state (FA 3.4): idle (play enabled, back disabled), playing (pause shown; the label swaps, no `aria-pressed` and no fill, taste D-21), paused, stepping (buttons stay enabled; input queued, see FA), ended (play becomes replay, next disabled). |
| Interactions | Click; keyboard shortcuts scoped to the player region (FA 3.8). |
| Motion | Border colour `--d-fast`. Icon swap play/pause instant (no morph). |
| Accessibility | Each button has a text label (visible mono text as in OPS: `pause`, `1×`); `aria-controls` the stage; disabled buttons use `aria-disabled` and stay focusable for discoverability. Step counter `step 3 of 11` in mono, `aria-live="off"` (caption region carries announcements). |
| Trace data | `index`, `total`, `state` from the player store. |
| Source | `OPS:107-115,463-474` (icons `M4 2v8M8 2v8`, `M3.5 2.2v7.6l6-3.8z`) |
| Parity | `orders-pipeline-simulator_t7s.png` top-right pills. |

### C4 Postgres node (slice 1: QP)

| Field | Spec |
|---|---|
| Purpose | A database holding a bounded number of pending rows, filling and draining. |
| Anatomy | QP uses the OPS isometric variant: iso cylinder, 8 rings; idle `--lo`, filled `--edge`, newest `--hi` (`INV:125`). PGN navy fill variant (8 bands, surface ellipse) is kept for a future Postgres concept page. |
| Props | `{ capacity: 8; filled: number; newestIndex?: number; label: string; sub: string; variant: 'iso'\|'flat'\|'fill' }` |
| States | empty (drained), filling (n of capacity), full, drained after flush (`INV:126`). |
| Interactions | Hover/focus opens C11 with the rows; pointer lift spring (C10). |
| Motion | Insert: ring tier change `--d-fast`; kick lift `--spring-lift`. Drain: ring opacity per ring delay `(CAP-1-i)*45 ms` (`INV:125`). Fill variant: bands `--d-fade`, surface `--d-enter`. |
| Accessibility | `<g role="img" tabindex="0" aria-label="{label}, {filled} of {capacity} rows">`; Enter or focus opens C11; Esc closes. RM: tiers change instantly. |
| Trace data | `filled` = count of `state.rows[table]` for the source table named in the capture; `newestIndex` derived from `step.diff.rows` (position of this step's last insert into that table); capacity is the largest `state.rows[table].length` over all steps of the trace, computed once from the player's
`scan(trace)` states (no new trace field, no constant; the prototype hard-codes `CAP=8`, `INV:167`). |
| Source | `PGN:28-40,61-86`, `OPS:224-231,378-385`, `PC2:113-127` |
| Parity | `orders-pipeline-simulator_t7s.png` (iso), `pipeline-components-2d.png` (flat). |

### C5 Stage and final table nodes (slice 1: QP)

| Field | Spec |
|---|---|
| Purpose | A staging area holding one load, and a target table built from successive loads. |
| Anatomy | OPS iso: stage = dashed ground slot + plate slab with row and column lines; final = dashed base + stack of up to 7 plates (pitch 11), oldest fades past 7 (`INV:132`). Flat PC2 variant: rounded rect `rx 28`, header rule, row stubs, newest row in `--hi`, final adds dashed incoming slot (`INV:130`). |
| Props | `{ kind: 'stage'\|'final'; loads: { id: string; rows: number }[]; newestLoadId?: string; label: string; sub: string; variant: 'iso'\|'flat' }` |
| States | empty slot, holding a load, ghost (load in transit), final with n plates, final with oldest fading. `INV:131` |
| Interactions | Hover/focus opens C11 (table of loads `load / rows / loaded`, `INV:173`). |
| Motion | Plate enters `y -64 → -2, opacity 0 → 1`, `--d-enter`; row lines stagger `--stagger-row`; ghost glides to final `--d-travel` 1150 ms while rows fade; new final plate drops `y-70 → y` `--d-enter` (`INV:133`). The question page's accent fills the plate written in this step (P1). |
| Accessibility | As C4: focusable group, label includes row and load counts. RM: plate appears in place. |
| Trace data | `loads` derived per node from `state.rows[table]` for the stage and target tables named in the capture (rows grouped by their load key), `newestLoadId` from this step's `step.diff.rows` inserts into that table; the target node's caption names the table from the capture (the prototype's `snowflake · orders_raw` is replaced by the captured Iceberg table name). |
| Source | `PC2:129-160,164-203`, `OPS:232-253` |
| Parity | `orders-pipeline-simulator_t7s.png`, `pipeline-components-2d.png` stage states row. |

### C6 API node, packets and guide lines (slice 1: QP)

| Field | Spec |
|---|---|
| Purpose | The source emitting events and the wires data travels on. |
| Anatomy | API: rounded rect `rx 40` + `</>` glyph + status dot r 3.5 + underline stubs (flat) or iso box with lid dot (OPS). Guides: `--dash-guide`, `--lo`. Packets: event pill 38x22 with `{ }`, batch = three stacked pills/slabs, ghost = dashed + solid pill (`INV:136-137`). |
| Props | API `{ label: string; sub: string; emitting: boolean }`; Wire `{ id: string; from: NodeId; to: NodeId; tier: 'rest'\|'live'\|'hover' }`; Packet `{ id: string; wire: string; kind: 'event'\|'batch'\|'ghost'; t: number }` |
| States | Dot on/off (static, never pulsing: SLOP tell 10, `SLOP:26`); wire rest (`--lo`), live (`--mid`) while a packet flies, hover (`--edge`) (`INV:74`). Packet fill: `--accent` (moving data is the one coloured thing, P1). |
| Interactions | Hover/focus a wire opens C11 with the payload (`POST /v1/events` JSON) or the copy/merge statement (`INV:173`). |
| Motion | Packet travels along the wire path, `--d-travel` 950 (event) / 1050 (batch) ms, `--ease-hl`; wire tier change `--d-fast`. SKT infinite glide not adopted. |
| Accessibility | Wires are focusable `<path>` groups with `aria-label="{from} to {to}"`; packets are `aria-hidden` (the caption announces them). RM: packet appears at the destination end of the wire for one step dwell, then lands. |
| Trace data | Packets are derived from `step.diff`, not stored: each `RowChange` with `op: insert` in `step.diff.rows` whose `key` is already in another table's `state.rows` moves along the wire from that table's node to the inserted table's node; rows moving together between the same two tables form one packet; `event` for one row, `batch` for several; payload is the moved `RowChange.after`. Wire tier derived (live if a derived packet is on it this step). |
| Source | `PC2:101-111,205-222`, `OPS:219-223,356-370`, `SKT:34` |
| Parity | `orders-pipeline-simulator_t7s.png`, `dc-e-line-sketchbook.png` (packet shapes). |

### C7 Delta Lake log diagram (deferred)

Purpose: Delta log commits over storage files with version switch. Anatomy, states, data and motion as `INV:142-146`.
Deferred to the first Delta page. Props sketch `{ commits: Commit[]; files: DataFile[]; version: number }`. Parity
`dc-delta-lake-teal-fill_v3.png` (filled state needs http capture, `INV:234`). Accent teal (2.3).

### C8 Iceberg metadata tree, flat (slice 1: CP)

| Field | Spec |
|---|---|
| Purpose | Show which metadata, snapshot, manifest and data files a snapshot reaches. |
| Anatomy | `viewBox 680x470`; one left layer label per layer in `--t-mono-xs` (the layer list is set by the sourced claims (IC-*); the prototype draws five; P1-04 settles it before P2 ports C8 and C9); pills per layer (`rx = h/2`, h 36); cubic edges with 30 px control offset; data-file blocks `rx 20` with four bands; below: summary line (C15), entries table (C1 compact), one explanatory sentence (`INV:149`). |
| Props | `{ layers: Layer[]; nodes: TreeNode[]; edges: Edge[]; selectedSnapshot: string }` with `TreeNode = { id; layer: 'catalog'\|'metadata'\|'manifest-list'\|'manifest'\|'data'; label; state: 'current'\|'write'\|'normal'\|'past'\|'off'\|'dead' }` |
| States | Pills cur/on/past/off with ICE fill/stroke/text triples (`INV:55`); files live/dead/fresh; dead = `--dash-removed`. |
| Interactions | Snapshot switch C2(c); hover/focus a pill or file opens C11 with that file's fields from the capture. |
| Motion | fill/stroke/opacity `--d-fade` `--ease-hl` (`INV:152`). Switching snapshot: all changes together (one beat), no stagger. |
| Accessibility | SVG `role="group"` with `aria-label`; each pill and file is focusable in layer order (top to bottom, left to right), label `"{layer}: {label}, {state}"`. The entries table is the text equivalent. RM: instant colour change. |
| Trace data | Nodes derived from `state.files`, grouped into layers by `FileChange.kind` (`FileKind`), ordered by first appearance; edges join files in consecutive layers and are computed in the component (the trace has no edge or tree field); state per node from the selected snapshot and the step diff. Labels (`metadata.json` names, snapshot ids) come from the capture only; the prototype's ids (`INV:151`) are placeholders and are not shipped. |
| Source | `ICE:36-59,86-134` |
| Parity | `dc-apache-iceberg-glacier-fill.png` (shapes; labels blank under file://, `INV:28`). |

### C9 3D Iceberg block with story (slice 1: CP, main visual)

| Field | Spec |
|---|---|
| Purpose | One object for the whole table: stacked layers that open to show the files a commit writes and a read visits. The layer list is set by the sourced claims (IC-*); the prototype draws five; P1-04 settles it before P2 ports C8 and C9. |
| Anatomy | Stage card `--r-xl`, SVG `viewBox 900x700` with `#world` and `#labels`; bottom bar [hint sentence, view C2(d) `3D / eye level / 2D`, separator, `keep open` toggle]; facts panel [kind dot + op word, title `--t-h2`, SQL C12, chips C15, snapshots C1, "what just happened" list]; legend C17 in the page header. `INV:155` |
| Props | `{ playerId: string; view?: 'iso'\|'eye'\|'flat'; pinned?: boolean }` (geometry computed in the component from entity type and order; the trace carries no layout) |
| States | closed (`ex=0`), open (`ex=1`), pinned, orbiting (drag), item hover (story paused), per-item state normal/current/write/read/dead (2.4). |
| Interactions | Pointer enter opens, leave closes unless pinned; focus opens; drag orbits (azimuth `-dx*.45`, elevation clamp 0..75 with `dy*.35`, 4 px threshold); view buttons iso `{a:42,e:28}`, eye `{a:32,e:0}`, flat `{a:0,e:0}`; hover/tap an item opens C11 and pauses the player; leaving resumes only if the player was playing (`INV:157`). Story is no longer a self-looping timeline: steps come from the trace player (fixed decision 4). |
| Motion | open/close `--d-camera`; view change `--d-view`; appear `op 0→1, dz 40→0` `--d-enter` then colour `--d-paint`+250; vanish `op→0, dz 26` `--d-vanish` `--ease-in`; paint `--d-paint` `--ease-out`; connector draw `--d-vanish` `--ease-inout` with a moving 3.2 px dot; read pass `--d-scan-step` per level, `--d-scan-hold` hold (`INV:160`). |
| Accessibility | Stage region `role="group"` `aria-roledescription="3D diagram"`, `aria-describedby` the step caption; items reachable in a flat focus order (layer by layer); `keep open` is `aria-pressed`; drag has a keyboard equivalent (Shift+Arrow orbits 15 degrees) and the view buttons cover all fixed angles. RM: camera snaps, no orbit inertia, items appear in final colour; the 2D view is offered as default when RM is set (to be confirmed at the Fable gate). |
| Trace data | Items f/m/s/v/cat derived from `state.files` by `FileChange.kind` (`FileKind`), order of first appearance, with state per step from `step.diff.files` ops; panel fields: op word from `primaryMove(step)`, SQL text from `step.sql.path`, chips and snapshots rows derived from `state.files`, log lines from `step.title`/`step.caption`, source cards from `step.cards`. Every SQL string is from the capture. |
| Source | `IT:101-139,154-578` |
| Views as lab ids | Each view is its own lab id, ticket, fixture, tests and parity shots (06 Component lab): C9-3d (iso `{a:42,e:28}`, with the projection core, block shell and facts panel, P2-08a), C9-eye (`{a:32,e:0}`, P2-08c), C9-2d (`{a:0,e:0}`, P2-08d), and C9 (the three composed behind the view switch, P2-08e). A change request names one of these. |
| Parity | C9-3d: `iceberg-table-inside-out.png` (closed, panel idle), `_hover-open.png`; C9-eye: eye-level capture of the IT prototype over localhost (`results/sprint-1/parity/ref-c9-eye.png`, P2-08c); C9-2d: `_2d.png`. All are dark-only: the light version follows section 3 (geometry from the prototype, colour from the light token set). Rendering technique decided by the Phase 2 arena (FA section 7: A SVG/CSS, B WebGPU, C hairline). |

### C10 Orders pipeline simulator (slice 1: QP, main visual)

| Field | Spec |
|---|---|
| Purpose | Show the hourly load moving rows from source to target through stage, step by step. |
| Anatomy | Stage SVG `1200x640` layers `#guides #objs #air #hits`; captions under each solid in mono; top-left read-out (C15); phase list (C16) and controls (C3) under the stage. OPS top bar, brand and footer hint are shell and are not copied (`INV:215`). |
| Props | `{ playerId: string }`. Node positions and `GUIDE` wire coordinates (OPS `w1:[172,326] w2:[475,646] w3:[836,982]`, `INV:139`) are computed in `pipeline/iso.ts` from entity type and order of first appearance; the trace carries no layout. |
| States | Per node (C4-C6); wires rest/live/hover; phase on/done/pending. |
| Interactions | Hover/focus wire or solid opens C11 (tap toggles on touch); pointer lift spring up to 14 px; controls via C3. The prototype's auto loop (`cycle`, `INV:167`) is replaced by trace steps. |
| Motion | Intro: none (SLOP tell 19; the prototype's `.lift` stagger `INV:169` is dropped because it is entrance decoration). Per step: see section 6 vocabulary. |
| Accessibility | As C4-C6 per element; whole stage `aria-describedby` the caption; at 390 px see section 9. RM: discrete steps (FA 3.4). |
| Trace data | Entire `SimState` of the question's capture. |
| Source | `OPS:118-142,162-483` |
| Parity | `orders-pipeline-simulator_t7s.png` (light), `orders-pipeline-simulator.png`, `_hover-pg.png`. |

### C11 Hover / inspect card (slice 1: CP, QP)

| Field | Spec |
|---|---|
| Purpose | Show what is inside the thing under the pointer or focus. |
| Anatomy | Opaque plate `--r-md`, 1px `--edge` (taste D-20); header [title `--t-card-title`, chip C15]; body one of: pre (C12), key/value grid `auto 1fr`, mini table, trailer `+ 3 more rows` (`INV:172`). |
| Props | `{ anchor: DOMRect \| SVGRect; title: string; chip?: string; body: { kind: 'json'\|'sql'\|'kv'\|'table'; ... }; trailer?: string; mode: 'follow'\|'anchor' }` |
| States | hidden, open, flipped near edges (`INV:174`), pinned on touch. |
| Interactions | Opens on hover (IT: follows pointer with 18 px offset; OPS solids anchor above) and on focus; Esc closes; tap toggles on touch. No delay on subsequent hovers within 300 ms (emil-design-eng "Tooltips: skip delay on subsequent hovers"). |
| Motion | In `y 6 → 0, opacity` `--d-card-in` `--ease-hl`; out `--d-card-out`; follow `250 ms` (`INV:100`); new rows `opacity 0, y -6` 400 ms. |
| Accessibility | `role="dialog"` non-modal when opened by focus, `aria-labelledby` its title; trigger has `aria-expanded` and `aria-controls`. Content is also present in the facts panel or a table on the page (no information only in a hover). RM: no translate, opacity only at `--d-rm`. |
| Trace data | Card content resolved from the hovered entity in the current step's state. |
| Source | `IT:72-82,376-390`, `OPS:81-99,289-342`, `PC2:45-53,269-326` |
| Parity | `iceberg-table-inside-out_hover-open.png`, `orders-pipeline-simulator_hover-pg.png`. |

### C12 Code block (slice 1: CP SQL, QP SQL and JSON)

| Field | Spec |
|---|---|
| Purpose | Show the exact statement or payload of the current step. |
| Anatomy | `pre` `--r-sm` inside cards, `--r-md` standalone; 1px `--mid` border; padding 12/16; `--t-mono-md`; keys `--muted`, values `--ink`, one emphasised value in `--accent` (P1: only if it changed this step). No syntax highlighter (`INV:178`). Shiki (`SRC:18`) is not used for these blocks for that reason; Shiki stays available for prose code in MDX with a token theme of only `--ink`/`--muted`. |
| Props | `{ lang: 'sql'\|'json'; code: string; emphasis?: { line: number; from: number; to: number }[]; caption?: string; cardId?: CardId }` |
| States | static; emphasised range; overflow scroll-x. |
| Motion | Text change between steps: crossfade `--d-fast`; Motion Primitives `TextEffect` is allowed for the step caption, not for code. |
| Accessibility | `<pre><code>` with `aria-label` naming the statement; horizontal scroll container focusable (`tabindex=0`) when overflowing. |
| Trace data | The text of the file at `step.sql.path` (under `sql/`), loaded at build; JSON payloads from the `view` file of the hovered `FileChange` or a `RowChange.after`. |
| Source | `SKT:43-50`, `IT:53`, `PC2:50,273-284`, `OPS:87-89,201-205` |
| Parity | `dc-e-line-sketchbook.png` JSON, `iceberg-table-inside-out_hover-open.png` SQL. |

### C13 Event card (slice 1: QP)

Purpose: one source event in full. Anatomy: `--r-lg` card, 1px `--mid` border (SKT 1.8 `#b9b9be` not adopted), title
`POST /v1/events` style `--t-card-title`, pill (C15) with type and size, JSON C12 inside (`INV:181`). Props
`{ title: string; pill: string; json: object; emphasisKey?: string }`. States: static; key emphasised when its value is
the one moving this step. Motion: none beyond C12 crossfade. Accessibility: `<figure>` with `<figcaption>`. Trace data:
`json` is the `after` row of the first `RowChange` in `step.diff.rows` (as P2-06e tests), from the capture. Source `SKT:38-51`. Parity `dc-e-line-sketchbook.png` left card.

### C14 Dark data table (slice 1: QP source rows, target rows, model, DQ results, resilience totals)

Purpose: a plain table of rows (no sort, no density) such as the source table's pending rows. Anatomy: `--r-lg`
wrapper, th `--t-mono-sm` lowercase `.06em`, rows 40, divider `--divider`, hover `--row-hover`, newest row in
`--ink` with accent id (`INV:184`). Props `{ columns: Column[]; rows: Row[]; newestKey?: string; caption: string }`.
Built as C1 with `sortable=false, density=fixed`; one component, two presets (smallest change). Parity
`dc-e-line-sketchbook.png` right table.

### C15 Readouts and chips (slice 1: CP, QP)

Purpose: one-line state summaries and labelled values. Anatomy: chip = pill `--r-pill`, 1px `--mid`, `--t-mono-sm`,
muted label + ink value (`metadata v2`); summary line in mono; caption pair `<em>name</em><span>state</span>`
(`INV:187`). Props `{ kind: 'chip'\|'line'\|'caption'; label?: string; value: string \| number; cardId?: CardId }`.
Motion: numeric value change uses `@number-flow/react` (installed, `site/package.json:13`) at `--d-fast`; RM instant.
Accessibility: values in `<data value>`; the summary line is part of the step caption live region only if it changed.
Trace data: derived fields (counts) computed by the reducer, never typed. Interpunct use counts against the slop budget
(section 9). Source `IT:54-56,122-126`, `ICE:30,62`, `OPS:66-69`, `PC2:37-38,49`. Parity `iceberg-table-inside-out.png`
panel chips.

### C16 Phase list (slice 1: CP step rail, QP phases)

Purpose: name the phases of the run and mark the current one. Anatomy: OPS `ol` with 7 px circle bullets, on =
filled `--ink`, done = `--muted`, pending = `--edge`, plus a mono status line for the current phase (`INV:190`). The
SIM pill variant (`INV:191`) is lab-only (deferred). Props `{ phases: { id; label }[]; currentId: string; status: string }`.
Interactions: clicking a phase seeks to its first step (extension, spec N3, taste D-10). Accessibility: `<ol>` with
`aria-current="step"` on the current item; status line is the player's live caption. Motion: dot fill `--d-fast`.
Source `OPS:72-78,137`. Parity `orders-pipeline-simulator_t7s.png` bottom-left. Numbering is a real sequence, so not
SLOP tell 9.

### C17 Legend (slice 1: CP)

Row of items: 16x8 `--r-xs`-like swatch (radius 4 per `INV:194`, exempt drawn detail) + label: write, read, current,
no longer referenced (dashed). Static, `aria-hidden` because the same meaning is in labels and the panel. Props
`{ items: { state: StateToken; label: string }[] }`. Source `IT:28-30,93-98`. Parity `iceberg-table-inside-out.png`
top right. Changes with O-1 (read colour).

### C18 Listing card and filter bar (slice 1: IX only; filter bar deferred)

Decision U-4 (r4) closes Q-4 and D-04: the boxed scenario-card look is dropped; the card follows the inspiration
sites in `taste/sources.md` (rows 24-25).

| Field | Spec |
|---|---|
| Purpose | One entry in a listing. |
| Anatomy | No box, no border, no plate, no shadow. (1) Media tile: the page's own UI shown in the card (behaviorai, `SRC:25`): a still of the page's main visual at its first trace step (C9 for a concept, C10 for a question), 16:10, `--r-lg` crop only. (2) Caption row under it (astapable, `SRC:24`): left, small tags in `--t-mono-sm` `--muted` (kind and tool, one category line); right, title in `--t-name` sans 600 and one sentence in `--t-body` `--muted`. |
| Props | `{ kind: 'concept'\|'question'; tool: Tool; title: string; summary: string; href: string; tags: string[]; media: { src: string; alt: string } }` |
| States | default, hover (title underline via the skiper40 link wrapper `components/page/link.tsx`, one of the real exports `Link000..Link005`), focus-visible (focus ring around the whole link). |
| Interactions | Whole card is one link (single tab stop); no Start button. |
| Motion | Link hover only (skiper40, `--d-fast`). No card lift, no media zoom. |
| Accessibility | `<article>` with heading; link wraps the card; media `alt` describes the state shown. |
| Data | From the page registry (FA 2.1), not from a trace; `media` from `site/public/stills/` (P3-04). |
| Source | astapable computed styles (`SRC:24`), behaviorai card (`SRC:25`); `SCN:31-139` only for the tag vocabulary. |
| Parity | No prototype: references are `results/sprint-1/parity/ref-astapable-card.png` and `ref-behaviorai-card.png`, captured through Playwright MCP by P2-14. Light reference sites, so the dark version follows section 3 in reverse (06 Component lab). |

### C19 Workspace panels (slice 1: QP inspector, validator, curveball card, rubric as scripted read-only panels; interviewer chat, drag palette, scratchpad deferred)

| Field | Spec |
|---|---|
| Purpose | Inspector: the configuration of the selected node in the current step. Validator: checks against the trace (for example, a rerun leaves the row count unchanged) with pass/warn/fail. Curveball card: one scripted constraint change and the design's answer. Rubric: what a strong answer covers, each item linking to its section. |
| Anatomy | Inspector: panel title, 2-col grid label / mono value (`INV:203`). Validator: list of badge + sentence. Curveball and rubric: SIM panel title + list (`SIM:44-195`), no input fields. |
| Props | Inspector `{ title: string; fields: { label: string; value: string; cardId?: CardId }[] }`; Validator `{ checks: { stepId: string; name: string; pass: boolean }[] }` (from `Step.checks`, 01 section 3.3); Curveball `{ title: string; body: ReactNode; cards: CardId[]; seekStepId?: string }`; Rubric `{ items: { id: string; text: string; href: string }[] }` |
| States | Inspector empty ("select a node"), filled; validator check pending (before its evidence step), pass, warn, fail. |
| Interactions | Selecting a node in C10 sets the inspector; clicking a validator row seeks to its evidence step. |
| Motion | Badge state change `--d-fast`; no list stagger. |
| Accessibility | Inspector as `<dl>`; validator as `<ul>` with status in text (`Pass`), not colour alone. |
| Trace data | Fields from the selected node's entry in `state.files` or `state.rows`; checks from `step.checks` (computed by the capture script; the site does not judge correctness itself). |
| Register | Explainer register in light first, then dark (section 3); lab tokens not used in slice 1. Each panel is its own lab id: C19-inspector, C19-validator, C19-curveball, C19-rubric. |
| Source | `SIM:44-195` |
| Parity | `dc-simulation-workspace.png` inspector and validator blocks (shape and proportion; colour from the explainer token set). |

### C20 Buttons (slice 1: all pages)

Hairline pill: height 32 (40 for primary on touch), `--r-pill`, 1px `--mid`, `--t-mono-md`, hover border
`--edge`/`--hi` `--d-fast`, pressed `aria-pressed` per C2, disabled .35 (`INV:208`). Lab: min-height 44, `--r-xs`,
primary accent fill white 600 13 px, secondary white with `--lab-border-strong`. Built on the installed shadcn
`components/ui/button.tsx` with variants `pill`, `pill-pressed`, `lab-primary`, `lab-secondary`; all colour from tokens.
Touch target 44x44 via padding at 390 px. Max two primary buttons per view (SLOP hard ban 7).

### Components with no prototype (built only from existing prototype parts)

Each needs its taste decision in `taste/taste.md` (ticket P0-07) before it is built (RB-3).

#### N1 Citation chip (taste D-08; built in P2-09a; lab id N1)

A C15 chip (`--r-pill`, 1px `--mid`, `--t-mono-sm`) holding the card's number in first-appearance order. Hover, focus
or click opens a C11 inspect card with the card's quote (verbatim), URL, doc version and fetched date; Esc closes.
The chip is a link to `#src-<CardId>` in the page's sources list (`CardId` is `<tool>--<slug>`, a valid anchor). No new
colour, radius or duration: all from C15 and C11. Accessibility: `<a>` with `aria-describedby` the card; C11 as in its
spec.

#### N2 Provenance ("how this was made") panel (taste D-09; built in P2-09b; lab id N2)

A C11-style card (`--plate`, 1px `--lo`, `--r-lg`, no shadow) collapsed by default as `<details>`. Inside: C15 readouts
for engine name and version, capture date, step count, sha256 (from `site/src/generated/manifest.json`); C12 code
blocks for the script path and the exact command. Every field comes from the trace header or the manifest; nothing is
typed. Counts against the page's tell 7 budget as one box (section 7).

#### N3 Step-control extensions (taste D-10; built in P2-01a for C3 and P2-01b for C16)

C3 gains back, next and reset buttons in the C20 pill style next to the prototype's play/pause and speed; C16 gains
click-to-seek (a phase item is a button that seeks to the phase's first step). Same tokens and states as C3, C16 and
C20; keyboard per 03 section 3.8.

#### N4 Architecture diagram (decision U-7, r4; taste D-15; drawn in P2-10, interactive in P2-10b; lab id N4)

| Field | Spec |
|---|---|
| Purpose | The services, tools and frameworks of a question's design and the data flows between them, beside the simulator, with the same design variant selected in both. |
| Placement | Required on every question page, at the top (Q-11, 2026-11-26): title, one instruction line, the load and run toggles, the diagram, the step controls and caption, then the text (replaces the order drawn in 7.5). Toggles, controls and caption sit in the article column. On a concept page only when its registry entry states `architecture.reason` (01 section 3.1); none in slice 1. |
| Narrow screens | When the left to right drawing does not fit, stages run top to bottom (`layout(data, true)`, 340 px wide); no sideways scroll. A card stays between the drawing's top and bottom, beside its node when there is room, so it never covers the toggles, controls or caption. SQL in this card wraps with a hanging indent (exception to D-23). The table node and the last edge name the selected load's table and write. |
| Build | `stack-diagram` skill's React/TSX output with official logos, restyled to tokens (section 5 restyle row). Nodes placed from the data file's `stage` (column) and `lane` (row) by `diagrams/architecture/layout.ts`; no hand-placed JSX. Data: `data/orders/architecture/<slug>.yaml` (04 section 6.1), read as `site/src/generated/architecture/<slug>.json`. |
| Anatomy | Toggle bar above the diagram: one C2 text segment group per variant axis the question defines (slice 1: `load` naive / idempotent; `run` initial / rerun / backfill). Containers `--plate`, 1px `--lo`, `--r-lg`. Node: official logo (unaltered, at most one per node, exempt from P4 as a mark) + label `--t-name` + sub `--t-mono-sm`. Edges 1px `--mid`, orthogonal, arrowheads required (an exception to P6): direction is shown by the arrowhead as well as the layout and edge label. |
| Props | `{ id: string }` (everything else from the data file; the player and the selected variant come from the enclosing `VariantScope`) |
| States | Node and edge: rest (`--mid`), active in the selected variant (`--edge`, label `--ink`), dimmed (`--lo`, label `--muted`), hidden (not rendered), hovered, pinned (1px accent outline). The edge whose data moves in the current step takes `--accent` (P1). |
| Interactions | Hover or focus a node or edge opens C11 (`mode="anchor"`) with its role in this design, the N1 chip of its card and a link to the concept page when the node has one; click or Enter pins, Esc or a second click unpins; one pinned card at a time. A toggle writes the page `VariantScope`: `load` switches the trace the simulator plays, `run` seeks the player to the first step of that phase; the simulator's own C2 toggle writes the same scope, so both always show one variant. Toggles appear only on question pages (a concept diagram, when allowed, has none unless its reason says so). |
| Motion | Tier change `--d-fast` `--ease-hl`; no flowing-edge animation, no auto-play. RM: instant. |
| Accessibility | `role="group"` with `aria-label`; nodes and edges focusable in data order (label "name: role"; edges "from to to: what moves"); toggles are C2 radiogroups; everything in a hover card is also reachable by keyboard and stated in the prose. |
| Trace data | None of its own. The accent edge: this step's `step.diff.rows` or `step.diff.files` move data between tables listed in the two nodes' `tables` (same rule as C6 packets). |
| Parity | No prototype: the P2-10 `stack-diagram` PNG (`results/sprint-1/diagrams/idempotent-hourly-orders-load-light.png`) for layout and section 5 for strokes. Light first; dark PNG in P5-N4. |

### Slice-1 coverage

Identical to 01 section 6 (lead decision L-7); change both or neither.

| Component | IX | CP | QP | Status |
|---|---|---|---|---|
| C1 | | x | | slice 1 (C14 is its preset on QP) |
| C2 | | x | x | slice 1 |
| C3 | | x | x | slice 1, with N3 |
| C4, C5, C6 | | | x | slice 1; C4 in neutral ink |
| C7 | | | | deferred |
| C8 | | x | | slice 1 |
| C9 | | x | | slice 1 |
| C10 | | | x | slice 1 |
| C11, C12, C15 | | x | x | slice 1 |
| C13, C14 | | | x | slice 1 |
| C16 | | x (step rail) | x | slice 1, with N3 |
| C17 | | x | | slice 1 |
| C18 | x | | | slice 1, one style (U-4: media tile plus caption row); filter bar deferred |
| C19 | | | x | inspector, validator, curveball card, rubric (scripted, read-only); interviewer chat, drag palette, scratchpad deferred |
| C20 | x | x | x | slice 1 |
| N1, N2 | | x | x | slice 1, no prototype |
| N4 | | | x | slice 1, required on question pages; concept pages only with a stated reason (none in slice 1) |

The index tiles are stills of C9 and C10 at step 1, captured by
`site/scripts/capture-stills.mjs` (P3-04); the stills are images, not live components on the index.

---

## 5. Diagram language

| Element | Rule | Source |
|---|---|---|
| Database | Cylinder: ellipse top, vertical sides, ring arcs `A58 19`; 8 rings unless the capture says otherwise. | `INV:228` |
| Service / API | Rounded rect `rx 40` + `</>` glyph + state dot. | `INV:228` |
| Table / stage | Rounded rect `rx 28` with header rule and row lines; newest row `--hi`. | `INV:228` |
| Metadata file | Pill, `rx = h/2`, h 36. | `INV:228` |
| Data file | Block `rx 20` with stacked bands (rx 5.5, h 11, pitch 17). | `INV:228` |
| Packet | Pill on the wire; event, batch (3 stacked), ghost (dashed + solid). | `INV:137` |
| Wire | Cubic Bezier vertical-start vertical-end for trees (`C` 30 px; 60-70 px for log diagrams); straight iso guides in pipelines. No arrowheads. | `INV:229` |
| Solid vs dashed | Solid = exists and referenced. `--dash-guide 2 5` = idle path or empty slot. `--dash-removed 3 5` = removed, deleted, unreferenced. | `INV:97`, `INV:224-225` |
| Hierarchy | By stroke tier `--hi/--edge/--mid/--lo`, never by thickness beyond `--stroke-live`. | `INV:74` |
| Fill | Only `--plate` for occlusion, tool ramp for filled bands, `--accent` for live/current (P1). | `INV:73`, `INV:225` |
| Labels | Node captions outside the drawing, centred below, name `--t-name` sans + sub `--t-mono-sm`; layer labels left-aligned `--t-mono-xs`; 3D labels at the slab corner with a short leader. | `INV:230` |
| Legend | C17, only when the diagram uses more than two states. | `INV:194` |

Restyling external diagram outputs (all must end in these tokens before shipping; RB-3):

| Tool | Output | Restyle rule | Where it is used |
|---|---|---|---|
| `stack-diagram` | HTML/PNG/TSX with official brand logos, grouped containers, orthogonal arrows | Keep official logos unaltered (logo colours are exempt from P4 because they are marks, not accents; at most one logo per node). Replace container fills with `--plate`, borders with `--lo` 1px, radius `--r-lg`, labels `--font-mono`; arrows: remove arrowheads where packets carry flow, else 1px `--mid`. Source `.src.html` and the light and dark PNGs go under `results/sprint-1/diagrams/`; only the restyled component goes into `site/src/diagrams/<page>/`. | N4 interactive architecture diagram on every question page, under the simulator (renderer in `site/src/diagrams/architecture/`, reading the architecture data file; no arrowheads, P6); the G-7 as-built diagram. |
| hairline (`@lucasmarkes/hairline`, React entry `@lucasmarkes/hairline/react`, shadcn wrapper `site/src/components/ui/hairline.tsx`) | Isometric line figures that answer the pointer (33 shipped; behaviour beyond this is claim HL-*, 03 section 13) | The wrapper reads theme tokens; check its strokes map to `--stroke-hair` and the four tiers and that its pointer response respects reduced motion (HL-02); no fill outside P1. New figures via skill `hairline-create`, integration via `hairline-adopt`. | Figures the prototypes do not have (none planned in slice 1; each would get its own lab id and ticket), and contender C in the C9 arena (FA section 7). The user's prototypes stay the source for C4, C5, C6, C9, C10. |
| Archify | Stepped walkthrough | User called it "too plain" (`TASTE:18`). Used for internal docs only in slice 1; if used on site, its steps become a trace and render through the trace player and these components, not its own UI. | Not on slice-1 pages. |

Every diagram is rendered to PNG and inspected before reporting (`CL:58`).

---

## 6. Motion system

### 6.1 Vocabulary (moves that explain a system)

| Move | Means | What moves | Duration / easing | Reduced-motion equivalent | Source |
|---|---|---|---|---|---|
| Travel | A record or batch goes from A to B | Packet along wire; wire tier `rest → live → rest` | `--d-travel` 950/1050, `--ease-hl`; wire `--d-fast` | Packet shown at destination end, wire `live` for the step dwell, then lands; no translation | `INV:139` |
| Appear | A file or row is written | Item `opacity 0→1`, `dz 40→0` (3D) or `y -6→0` (rows), then colour settles from write to normal | `--d-enter` then `--d-paint`; rows 400 ms + `--stagger-row` | Item present in write colour at step start | `INV:160`, `INV:174` |
| Swap | A pointer moves to a new target (the catalog/current reference) | Old edge `--dash-removed` fade, new edge draws via `stroke-dashoffset` with a 3.2 px dot | `--d-vanish` `--ease-inout` | New edge solid, old edge dashed, instantly | `INV:160` |
| Lift | A layer or object is examined | Layer explode `ex 0→1`; object pointer lift spring | `--d-camera` `--ease-hl`; `--spring-lift` | No explode animation: open state shown statically; no lift | `INV:157`, `INV:100` |
| Fade to unreferenced | An item stays on disk but nothing points to it | Stroke to `--state-dead`, `--dash-removed`, opacity to dim | `--d-fade` `--ease-hl` | Instant | `INV:150`, `INV:225` |
| Vanish | An item is removed | `opacity → 0`, `dz 26` | `--d-vanish` `--ease-in` | Removed instantly; the step caption says so | `INV:160` |
| Fill / drain | A buffer gains or loses rows | Ring tier per ring; drain delay `(CAP-1-i)*45 ms` | `--d-fast` per ring | Final tiers instantly | `INV:125` |
| Scan | A read visits levels top to bottom | Each level colours `--state-read` in turn | `--d-scan-step` per level, `--d-scan-hold` | All visited levels marked at once | `INV:160` |
| Count | A number changes | NumberFlow digits | `--d-fast` | Instant | `site/package.json:13` |
| Caption | The step's sentence changes | Motion Primitives `TextEffect` fade per word group | 260 ms total, no per-letter | Instant text swap | `SRC:31` |
| Enter (added 2026-12-14) | A concept or question page arrives | At first paint only, CSS only (runs before hydration): the header's crumbs, h1, lede and meta rise `y 6→0` with `opacity 0→1` in turn, then the block under the header (the stage plate) | `--d-rise` 280 ms each, `--stagger-row` 40 ms apart, `--ease-hl`; 4 x 40 + 280 = 440 ms in all (budget 450). Fill backwards only, so no transform is left on the page | None: the page is in place at first paint | Owner brief 2026-12-14; `site/src/app/globals.css`, `pageEnter` in `site/src/lib/motion.ts` |
| Map assemble (added 2026-12-14) | The home course map explains the course: the tracks are the stages data flows through | Once at first paint: the eight nodes Appear in flow order (sources, ingestion, streaming, storage, modeling, serving, then the quality rail and the platform frame), each wire draws left to right (a ground-coloured cover over the dashed wire retracts by `stroke-dashoffset`, so the wire stays dashed, P5), then ONE packet Travels sources to serving with the trail live behind it and lands (packet and trail are HTML moved by `transform`, so the compositor runs them); the stat line Counts at the landing (6.2 rule 2). Then still. Hover or focus on a node: its incoming wire goes live and one packet hops along it | Nodes `--d-card-in` 300 ms, `--stagger-row-max` 50 ms apart; wires `--d-fast`, batch lane `--d-paint`; packet sets off at 540 ms, `--d-travel` 950 ms, `--ease-hl`; trail and serving settle `--d-fast`: still by 1750 ms (budget 1800). Hop `--d-fade` 500 ms. No loop, no idle pulse, no shadow, glow or blur (P10), no arrowheads (P6) | The settled map at first paint, numbers in place; hover shows the live wire with no packet | Owner brief 2026-12-14; `site/src/components/home/course-map.css`, `mapAssemble` in `site/src/lib/motion.ts` |
| Route (added 2026-12-14) | The reader moves to another page | React `<ViewTransition>` on the main column, keyed by route: old column `opacity 1→0`, new `0→1`; the site bar and sidebar change at once. A 2 px accent bar at the top shows only when a navigation waits over 150 ms. After a client navigation, Enter and Map assemble stand down: the cross-fade is the page's one move | Old `--d-card-out` 200 ms, new `--d-card-in` 300 ms, `--ease-hl`; the bar creeps to 85% over 4 x `--d-view`, then fills and fades in `--d-card-out` | Instant swap; the bar shows full width without moving | Owner brief 2026-12-14; `site/src/components/page/route-motion.tsx` |
| Press (added 2026-12-14) | A button is pressed | `scale 1→0.98` while pressed; links and rows change colour on hover | `--d-fast`, `--ease-hl` | Instant | Owner brief 2026-12-14 |

### 6.2 Choreography rules for a multi-part step

Following the installed `choreograph` skill (cast, relationship per pair, sync secondary motion, adapt timing, exits):
1. One primary move per step: `primaryMove(step)`, derived from the step's diff (FA 3.1; the trace has no step `kind`). Everything else is secondary.
2. Order inside a step: cause before effect. Travel first; appear starts when the packet lands (sequence, not overlap);
   counters and captions change at the landing moment (sync secondary to the moment that matters).
3. Items of the same kind written in one step move together; rows may stagger at `--stagger-row`, max 8 items
   (cap total stagger at 400 ms).
4. A step's total animated time is at most its dwell minus 300 ms, so the reader sees the settled state. Default dwell
   at 1x: primary duration + 1200 ms; at 2x everything halves (OPS `timeScale(2)`, `INV:119`).
5. Interruption: NEXT during a running step completes the current step instantly (jump to end state) then starts the
   next; PREV snaps to the previous state with no reverse animation (reversed motion reads as a different event).
6. Exits are faster than entries (`--d-card-out < --d-card-in`; vanish uses `--ease-in`).
7. Nothing loops without state: no ambient motion, no idle pulses, no scroll-triggered reveals (SLOP tell 19). Amended 2026-12-14: the only moves without a step or an interaction are a page's one first-paint entrance (6.1 Enter), the home map's one assembly (6.1 Map assemble, still by 1.8 s) and the route cross-fade (6.1 Route). Each is finite, plays once, never on scroll, and is absent under reduced motion; after a client navigation only the cross-fade plays.

### 6.3 Performance budget for motion

- Animate only `transform` and `opacity` on HTML; on SVG, `transform`, `opacity`, `stroke-dashoffset`, and
  `fill`/`stroke` colour on at most 40 elements per frame (`animation-performance` skill, "What You Animate").
- Do not animate through React state per frame: motion values or WAAPI drive attributes (`animation-performance`
  "React: Don't Animate Through State").
- C9 projection recomputes polygons only while the camera moves; static frames do no JS work.
- Budget: p95 frame time at most 16.7 ms on a desktop at 1440, at most 33 ms with 4x CPU throttle; zero long tasks
  over 50 ms during a step. Measured as in FA section 8.

---

## 7. Page layouts

Grid: 12 columns, max 1400, gutter 24, margin 48 at 1440. At 390: 4 columns, margin 16, gutter 16.

### 7.1 Index, 1440

> Amended 2026-12-14 (owner, load experience): the first screen is two columns from 1024 px. Left: the h1, one
> sentence of promise, two paths (Start from zero, or Continue with the last topic read; Prepare for an interview) and a
> counted stat line (topics, walkthroughs, practice questions; "simulator" is a banned word on a page, TX-1). Right: the course map, the tracks drawn as the stages of a
> data platform in the order data flows, quality as a rail under the flow and the platform as the frame, each node
> linking to its section of the topic list below. The sketch below is the slice-1 plan it replaces.

```
+------------------------------------------------------------------------------------------------+
| System design for data engineers (t-name sans)                   concepts   questions   about   |  48 px bar, links = skiper40
+------------------------------------------------------------------------------------------------+
|                                                                                                |
|  H1 26/600: Learn data-engineering systems by watching one run, step by step.                  |
|  one sentence, t-body, muted                                                                   |
|                                                                                                |
|  +-------------------------------------------+   +-------------------------------------------+ |
|  |                                           |   |                                           | |
|  |   C18(b) media: still of C9, step 1       |   |   C18 media: still of C10, step 1         | |
|  |   6 cols, 16:10                           |   |   6 cols, 16:10                           | |
|  |                                           |   |                                           | |
|  +-------------------------------------------+   +-------------------------------------------+ |
|  concept  iceberg  |  Inside an Apache Iceberg     question  postgres iceberg | Load orders ... |
|                    |  table: what one commit writes                           | one sentence    |
|                                                                                                |
+------------------------------------------------------------------------------------------------+
| colophon line: sources, kits and their licences                                                |
+------------------------------------------------------------------------------------------------+
```

### 7.2 Index, 390

> Amended 2026-12-14: the course map is a compact strip under the promise (stages named by what they do: source,
> ingest, stream, store, model, serve), with the two paths and the stat line still on the first screen.

```
+----------------------------------+
| System design for DE        menu |
+----------------------------------+
| H1 (26, wraps)                   |
| one sentence                     |
| +------------------------------+ |
| | media still C9 (16:10)       | |
| +------------------------------+ |
| concept  iceberg                 |
| Inside an Apache Iceberg table   |
| one sentence                     |
| +------------------------------+ |
| | media still C10              | |
| +------------------------------+ |
| question  postgres  iceberg      |
| Load orders from Postgres ...    |
+----------------------------------+
```

Main visual: the two media tiles take more than 70% of the first screen.
Slop budget (at most 2): tell 2 not spent (tag chips, no interpuncts in card meta). Tell 7 not spent: the C18 card has
no box (U-4). Planned total: 0.

### 7.3 Concept page, 1440 (`data-tool="iceberg"`, light default, dark second pass)

```
+------------------------------------------------------------------------------------------------+
| bar (as index)                                                                                 |
+------------------------------------------------------------------------------------------------+
| H1: Inside an Apache Iceberg table: what one commit writes            C17 legend: write read  |
| one-sentence instruction, mono 12, muted: "Press play, or hover the block to open it."  cur dead|
+------------------------------------------------------------+-----------------------------------+
|  C9 stage card, r-xl, 8 cols (about 900 x 700)             |  facts panel, r-xl, 4 cols        |
|                                                            |  kind dot + op word               |
|                                                            |  title t-h2 (step title)          |
|               [ 3D block: N layers (P1-04) ]               |  C12 SQL of this step             |
|                                                            |  C15 chips: metadata, snapshot,   |
|                                                            |   live files, records             |
|                                                            |  C1 snapshots table               |
|  hint sentence      C2 view: 3D eye 2D | keep open         |  what just happened (log list)    |
+------------------------------------------------------------+-----------------------------------+
|  C3 controls: reset back play next 1x    step 3 of 11    caption (live region, one sentence)   |
+------------------------------------------------------------------------------------------------+
|  prose (MDX, 680 measure, 7 cols)                         |  citations rail (Cite markers)     |
|  ...                                                      |                                    |
|  C8 flat tree, 7 cols, with C2 snapshot switch            |  C1 entries table                  |
|  ...                                                      |                                    |
+------------------------------------------------------------------------------------------------+
|  How this was made (collapsible): trace file, script, engine, capture date, source cards       |
|  Sources: numbered list of source cards with verbatim quote and URL                            |
+------------------------------------------------------------------------------------------------+
```

### 7.4 Concept page, 390

```
+----------------------------------+
| bar                              |
| H1 (wraps to 3 lines)            |
| instruction sentence             |
| C17 legend (wraps, 2 rows)       |
| +------------------------------+ |
| | C9 stage, full width, 1:1    | |
| | default view 2D when RM      | |
| | tap item: C11 bottom sheet   | |
| +------------------------------+ |
| caption (live)                   |
| [sticky] reset back PLAY next 1x |
| facts panel (stacked):           |
|  op + title, C12 (scroll-x),     |
|  C15 chips wrap, C1 table        |
|  (scroll-x inside wrapper)       |
| prose                            |
| C8 tree (viewBox scales; labels  |
|  move below as a list)           |
| how this was made                |
| sources                          |
+----------------------------------+
```

Main visual: C9 has the largest area at both widths (8 of 12 columns, above the fold at 1440).
Slop budget (2): tell 2 interpuncts, spent on system notation only (snapshot table id cell `s1 · 4917…9301` style and
the summary line, copied from IT/ICE `INV:159`, `INV:187`), because the notation is the system's own print format; no
interpunct in prose or headings (`TASTE:40-42`). Tell 7 cards, spent on exactly three boxes (stage, facts panel and
the N2 provenance card), because P2 needs the object and its facts visibly separated and provenance is one bounded
record; prose, failure modes (C11 on hover only), figures and sources are unboxed. Total 2.

### 7.5 Question page, 1440 (`data-tool="iceberg"`, `data-register="explainer"`, light default, dark second pass)

```
+------------------------------------------------------------------------------------------------+
| bar                                                                                            |
+------------------------------------------------------------------------------------------------+
| H1: Load orders from Postgres into an Iceberg table every hour so that a rerun or a backfill  |
|     never double counts                                                                        |
| instruction sentence: "Step through one hourly load, then press rerun and watch the counts."   |
+------------------------------------------------------------------------------------------------+
|  C15 read-out (top-left)                                                                       |
|                                                                                                |
|   C10 stage, 12 cols, 1200 x 640                                                              |
|   [api] - - - [postgres] - - - [stage] - - - [iceberg table]                                   |
|   captions under each solid                                                                    |
|                                                                                                |
+------------------------------------------------------------------------------------------------+
| C16 phases: o extract  o stage  * merge  o verify   status line (live)    C3 reset back play next 1x |
+------------------------------------------------------------------------------------------------+
|  N4 toggles: load [naive | idempotent]   run [initial | rerun | backfill]  (shared with C10)    |
|  N4 architecture diagram, 12 cols: official logos, services and tools, data-flow edges;        |
|  hover/focus = C11 inspect card, click = pin                                                   |
+---------------------------------+--------------------------------+-----------------------------+
| C13 event / C12 source query    | C14 source rows (Postgres)     | C14 target table rows       |
| 4 cols                          | 4 cols                         | 4 cols                      |
+---------------------------------+--------------------------------+-----------------------------+
| C19 inspector (selected node), 6 cols        | C19 validator: rerun and backfill checks, 6 cols |
+----------------------------------------------+-------------------------------------------------+
| C19 curveball card, 6 cols                   | C19 rubric, 6 cols                               |
+----------------------------------------------+-------------------------------------------------+
| prose (MDX) with C12 MERGE statement from the capture | citations rail                          |
| How this was made / Sources                                                                    |
+------------------------------------------------------------------------------------------------+
```

Phase names in the wireframe are placeholders; real names come from the trace (owned by the data plan).

### 7.6 Question page, 390

```
+----------------------------------+
| bar                              |
| H1 (wraps)                       |
| instruction sentence             |
| C15 read-out                     |
| +------------------------------+ |
| | C10 stage, camera crops to   | |
| | the nodes active this step   | |
| | (aspect 4:3)                 | |
| +------------------------------+ |
| C16 phases (horizontal scroll)   |
| status line (live)               |
| [sticky] reset back PLAY next 1x |
| N4 toggles (wrap), N4 diagram    |
|  (scroll-x inside its wrapper),  |
|  directly under the C10 controls |
| C13 / C12 (scroll-x)             |
| C14 source rows (scroll-x)       |
| C14 target rows (scroll-x)       |
| C19 inspector                    |
| C19 validator                    |
| C19 curveball, C19 rubric        |
| prose, figure, sources           |
+----------------------------------+
```

Main visual: C10 spans 12 columns at 1440 and is the first block after the title at both widths.
Slop budget (2): tell 2 interpuncts on node captions in the system's notation (`postgres · orders` style from OPS
`INV:163`), because each caption pairs engine and object; no other interpuncts. Tell 7 cards on the three data panels,
the four C19 panels and the N2 provenance card, because they are repeated comparable items (state of each node) and
one bounded record. Total 2. Tell 9 is not spent: the phase list numbers a real sequence (`SLOP:25`).

### 7.7 Colophon page (1440 and 390)

Bar, H1 "Colophon", then plain prose lists in the explainer register at the 680 measure: Skiper UI credit with link,
Motion Primitives, Bklit, fonts, visx pattern licence (03 section 6.4). Links use the skiper40 wrapper. No cards, no
figures. Slop budget (at most 2): planned total 0 (no interpuncts, no boxes).

---

## 8. External sources: where used and where not

| Source | Used for | Not used for |
|---|---|---|
| Prototypes (`SRC:14`) | All components, tokens, diagram language | Page shells (`INV:210-219`) |
| Avoid AI slop rules (`SRC:15`) | Budget per page (section 7), hard bans | - |
| First five minutes audit (`SRC:17`) | Gate before user sees a page; score 16+ | - |
| data_modeling site (`SRC:18`) | MDX pattern, Shiki for prose code (token theme), results page | Its per-product themes; React Flow + ELK (not needed: diagrams are hand-laid SVG from the prototypes) |
| astapable (`SRC:24`) | C18 card: borderless tile then caption row, tags left, title and one sentence right, one grotesque weight 600 | Its ground `rgb(251,251,251)` (we use `#ffffff`), portfolio content, widgets |
| behaviorai (`SRC:25`) | C18 media shows the product UI itself (still of the page's main visual), title plus one category line; provenance on each page: "how this was made" panel with who checked, version, date; plain disclaimer line under data | Its Inter-on-white look |
| Motion Primitives (`SRC:31`) | Step caption `TextEffect`; transition panel between C11 contents; animated numbers only if NumberFlow is not enough | Scroll reveals, hero entrances |
| Skiper UI skiper40 (`SRC:32`) | All text links (one of its six hover styles, chosen in Phase 1, restyled to `--ink`/`--accent`); credit in colophon | Buttons, nav pills |
| Bklit (`SRC:33`) | Charts if a page needs one (none in slice 1); restyled: no gradients (`components/charts/gradients.tsx`), no glass (`tooltip/liquid-glass.tsx`), no shimmer (`use-grid-shimmer.ts`) | Diagrams |
| Watermelon (`SRC:34`) | Fallback only; `card-split-accordian.tsx` is installed but not used in slice 1; terms checked before any use | Anything a prototype covers |
| vgpu (`SRC:35`) | Only as the WebGPU contender in the Phase 2 arena (FA section 7) | Installed globally |
| `emil-design-eng`, `choreograph`, `animation-performance` | Technique: easing choice, popover origin, hover delay, choreography order, performance rules (sections 4, 6) | Overriding prototype values |
| `design-taste-frontend` | Its checker at the finish gate only (`TASTE:54` D-01) | Driving look or layout |
| `stack-diagram`, hairline, Archify | Section 5 | - |

---

## 9. Design review checklist (maps to RB-3..RB-6)

The design-reviewer drives the real page through the Playwright MCP tools and runs this on screenshots at 1440 and
390, light first (Phase 2 lab, G-3), dark in its own pass (Phase 5 lab, G-3d), at step 1, a middle
step and the last step of each trace, plus one hover-card state per page (under 30 shots, `~/.claude/CLAUDE.md`).

| RB | Check | How | Fail when |
|---|---|---|---|
| RB-3 | Each component traces to C1-C20 and its tokens | Component file header names its C-id; computed styles sampled against section 2 | A colour, radius, size or duration not in section 2 |
| RB-3 | Visual parity | Overlay against the screenshot named in the component's Parity row, same viewport | Shape, proportion or tier differs without a logged decision |
| RB-3 | No shells | Compare against `INV:210-219` | Any shell element present |
| RB-3 | One accent | P4 pixel sample | Second hue outside status pills and official logos |
| RB-3 | Extensions logged | N1 citation chip (D-08), N2 provenance panel (D-09), N3 C3 back/next/reset and C16 click-to-seek (D-10), N4 architecture diagram (D-15), O-1 read colour have taste.md entries | Missing entry |
| RB-4 | Slop budget | Count tells per page against section 7 | More than 2, or a tell spent that section 7 does not list, or any hard ban |
| RB-4 | Spacing | Sample margins and gaps | Off the 4-point scale |
| RB-4 | Radius | Sample radii | Off the scale in 2.7 |
| RB-4 | Copy | One instruction sentence per visual; no "quiet", "real", "seamless"; no two-word sentences | Any |
| RB-5 | Motion maps to state | Every animation has a step or interaction origin (FA 4) | Ambient or scroll-triggered motion |
| RB-5 | Reduced motion | Emulate `prefers-reduced-motion: reduce`; step through | Any travel/translate/camera animation; state missing |
| RB-5 | Performance | Frame-time report from FA 8 | Over budget without a written reason |
| RB-6 | First simulator step | From a cold load, first step reachable with one action (play or next), no install, account or config | More than one action, or any gate |
| RB-6 | First five minutes | `first-five-minutes-audit` score | Below 16/20 |
| RB-6 | Keyboard | Tab, Space, arrows reach every control and hover content | Any control or hover-only information unreachable |

## 10. Open items raised by this plan

- O-1 Read colour on Iceberg pages: neutral ink (proposed) or IT teal verbatim. For the Fable design gate.
- O-2 Lab font: Bricolage + DM Mono (proposed) or SCN/SIM Inter family if the lab register is ever used (not in
  slice 1). Open for the user.
- O-3 Light values for fill-set accents (ramps, strong, fresh) and `--divider`, `--row-hover`, `--faint` light: now
  ticket T-00 (Phase 0), measured from the prototypes served on localhost (allowed, U-5) or derived by a stated method.
- O-4 gsap power2 curves to CSS: to be measured by overlay, not chosen by hand.
- Taste questions 2 and 4 (`TASTE:59,61`) are closed by the user (r4: light first then dark, section 3; one C18 style,
  section 4). Q-8 answered by default in section 2.3.
