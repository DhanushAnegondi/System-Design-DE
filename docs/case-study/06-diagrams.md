# 06 Diagrams

Every architecture on the site is drawn with the site's own board components in HTML and SVG, with official product logos and smooth thread connectors.
The static style copies six reference images the owner generated with Google Gemini. The site never ships a generated image; it redraws that kind of picture from data.
Isometric line figures and 3D blocks cover the few concepts where the reader must see what sits inside what.

## Three kinds of diagram

| Kind | What it shows | Built from | Where |
|---|---|---|---|
| Static boards | Tables, internals, payloads and flows in the reference-image style | `Board`, `HeaderBox` and friends | `site/src/components/boards/primitives.tsx`, one `boards.tsx` per stage |
| Production board | The production architecture of a topic, in tiers, with official logos | One data file per topic | `site/src/content/arch/`, `site/src/components/preview/production-board.tsx` |
| Figures in 3D, eye level and 2D | Placement and containment: files under metadata, rows in partitions | The owner's Iceberg and Delta prototypes | `site/src/components/proto/iceberg/iceberg-block/`, `proto/delta/delta-block/` |

Every page carries static boards plus an interactive view (SC-5), and a production board (DL-39, `taste/decision-log.md:534`). The owner set that pairing on 2026-11-26 with "the static , interactive is awesome, you need to do this for all the topics" (`ledger/2026-11-26/user-request-boards-ship.md:3`, S-1).

## How the static style was chosen

The owner asked for each architecture to have a static explanation view "in the style of" the reference folder: white, black rounded outlines, blue headers, a mono hand-drawn feel, real payloads and code (`ledger/2026-11-26/user-request-visuals-nav.md:41-43`, V-13). The folder is `components/reference images for static page architecture/`. It holds six JPG files whose names carry the Gemini label.

The owner then wrote that they did not know which image model had been used and asked to keep using it (`ledger/2026-11-26/user-request-boards-ship.md:3`). The answer recorded beside it is S-4: no image model was used. The boards are HTML and SVG written by a coding agent from captured data, and the reference JPGs are the owner's own (same file, line 11).

So the site draws only that type of picture, and draws it in code. That keeps every number on a board tied to a run or to stated arithmetic, which a generated image cannot promise.

The style turned into tokens and one component:
- A scaffold palette from the images: paper `#ffffff`, header blue `#6eb1e5`, code blue `#cae8ff`, table head `#b9ddfd`, card grey `#e2e2e2`, highlight yellow `#ffe8a8`, wire `#285c92`, ink `#101010` (`site/src/styles/tokens.css:12-19`).
- Board text in IBM Plex Mono, the font family kept for boards only ([module 04](04-components-and-ui.md), fonts).
- `HeaderBox`, a rounded box with a blue header band and an optional logo (`primitives.tsx:68-80`). That is the reference images' main shape.
- `Board` lays panels out wide on a 1000-unit canvas and, on a phone, stacks them with a short arrow between each (`primitives.tsx:32-66`). A panel may carry its own phone drawing.

## The six reference images

No prompt was saved in the repo. A search of `taste/`, `ledger/`, `docs/` and `playbook/` found none. The prompts below are **reconstructed from the images and verified by inspection**. They are not the original prompts.

Each prompt was checked clause by clause against the image at full size. Only clauses seen in the image were kept. All six images are 2752 x 1536 px, close to 16:9; the copies here are scaled to 1600 x 893.

The link from each image to a site component was not recorded either. The "drove" column is inferred from matching titles, shapes and labels, and says so.

### Reference 1: table card with a snapshot

![Reference 1](figures/06-ref-1-table-card.jpg)

Image type: flat data table illustration with a sketched frame.

Prompt:

> A flat technical illustration of a database table on a white background, 16:9, all text in a monospace font. A large rounded frame with a thin, slightly sketchy black outline holds everything. Top left, a small blue database cylinder icon of stacked discs, then the title "TABLE: SALES_DB.ORDERS (ROWS & COLUMNS)" in large black capitals. Below, a table ruled with straight black grid lines, four columns with light blue header cells: order_id, order_date, amount, file_location. Five rows: 101, 2026-01-10, 50.00, 001.parquet; 102, 2026-01-12, 120.00, 001.parquet; 103, 2026-01-25, 85.00, 002.parquet; 104, 2026-02-02, 200.00, 003.parquet; 105, 2026-02-05, 45.00, 003.parquet. Amounts right aligned. The last two rows are filled pale yellow and are a little narrower than the rows above, and a thin curly brace in the space to their right is labelled "Snapshot 2". Flat fills, no shadows.

| Clause | Seen in the image |
|---|---|
| Flat style, white background, monospace text | yes |
| 16:9 | yes (2752 x 1536) |
| Rounded frame with a thin, slightly sketchy black outline | yes |
| Blue database cylinder icon of stacked discs, top left | yes |
| Title text in large black capitals | yes |
| Four columns, light blue header cells, straight black grid | yes |
| Five rows with the listed values | yes |
| Amounts right aligned | yes |
| Last two rows pale yellow and narrower than the rows above | yes |
| Curly brace to their right labelled "Snapshot 2" | yes |
| Flat fills, no shadows | yes |

Drove (inferred): the "Logical rows" board of the Iceberg concept, `site/src/components/stages/iceberg-one-commit/boards.tsx:210`. It keeps the `file_location` column, the yellow rows for the newest load and the brace label.

The two built-board shots in this module, this one and the one under reference 6, are dated history: early sprint-2 captures from `results/sprint-2/`. Two things changed since. Square-elbow wires were replaced by smooth threads, and boards now draw every wire with the thread geometry (AR-1; `primitives.tsx:6`). The "captured from ..." footnote under each board was removed (TX-1; `playbook/ux-laws.md`, page text).

![Built board for reference 1](figures/06-built-iceberg-rows-1440.png)

### Reference 2: a lake table and its consumers

![Reference 2](figures/06-ref-2-lake-consumers.jpg)

Image type: layered architecture illustration with icons, hand-drawn style.

Prompt:

> A hand-drawn style architecture diagram on a white background, 16:9, black monospace labels. Top row, four large icons with captions: three yellow and gold bars rising left to right, "BI"; a teal panel with a white line chart and white bars, "Reports"; an orange circle with a white network glyph, "Machine Learning"; and a sketched magnifying glass over a small bar and line chart, "Data Science". Below them a wide pale blue rounded bar labelled "Iceberg Catalog & Governance Layer", with a thin black upward arrow from the bar to each icon. Below the bar, four more upward arrows into it from a large rounded box headed by the Apache Iceberg logo and "APACHE ICEBERG" in large capitals. That box has no bottom edge: it runs off the bottom of the canvas, and its top border runs right to a bucket icon "S3/ADLS/bucket" on its top right corner. Inside it, a rounded box captioned "Open Table Dir2" holds a rounded box labelled "metadata" at its foot, with blue pills v1.metadata.json, v2.metadata.json, v3.metadata.json, snap-1.avro, manifest-1.avro, manifest-2.avro in two columns and a stack of yellow folders captioned "other files"; under that box, four blue file icons whose names, 001.parquet to 004.parquet, are blue. To the right, a second rounded box captioned "Open Table Dir1" holds a yellow folder "Metadata" over a stack of three blue floppy-disk icons "Parquet Files". Far right, outside the box, a yellow document with a terminal prompt glyph, "ICEBERG Code", with an arrow pointing left to a small blue hub icon just inside the box's right edge.

| Clause | Seen in the image |
|---|---|
| Hand-drawn style, white background, 16:9, monospace labels | yes |
| Four consumer icons with the listed colours and captions | yes |
| Pale blue catalog bar with an arrow up to each icon | yes |
| Four arrows up from the Iceberg box into the bar | yes |
| Apache Iceberg logo and "APACHE ICEBERG" heading | yes |
| Iceberg box open at the canvas bottom, top border running to the bucket | yes |
| Bucket icon "S3/ADLS/bucket" on the top right corner | yes |
| "metadata" box with the six blue pills in two columns | yes |
| Yellow folders captioned "other files" | yes |
| Four parquet file icons with blue names, "Open Table Dir2" | yes |
| "Metadata" folder, floppy-disk stack "Parquet Files", "Open Table Dir1" | yes |
| "ICEBERG Code" document with terminal glyph, arrow to a hub icon inside the box edge | yes |

Drove (inferred): the panels "Catalog and storage layer" and "Table readers and consumers" of the Iceberg concept, `iceberg-one-commit/boards.tsx:683` and `:698`. One part was not copied. The BI icon looks like a real product's mark used for a generic role, which IC-3 forbids on the site (`playbook/ux-laws.md`). The orange "Machine Learning" icon may read the same way, as a cloud product's mark (a judgement, not checked against that product's logo).

### References 3 and 4: Kafka Streams pipeline

![Reference 3](figures/06-ref-3-kafka-streams-a.jpg)

![Reference 4](figures/06-ref-4-kafka-streams-b.jpg)

Image type: left-to-right data flow diagram with code and payload cards.

The two files differ in bytes (their hashes do not match) but show no difference at full view. One prompt covers both.

Prompt:

> A clean flat technical data flow diagram on a white background, 16:9, all text in a monospace font. Title at top in large black capitals: "KAFKA STREAMS DATA PROCESSING PIPELINE". Five columns, left to right. 1: a white rounded box with a blue header "SOURCE: MySQL Database (CDC)" holding a small table with columns id, customer_id, item_id, quantity, price, status and the row 101, 'C55', 'P99', 2, 100.00, 'PENDING'. A dark blue line leaves its bottom, turns right, passes a Kafka logo labelled "DEBEZIUM & KAFKA CONNECT" and ends in a blue triangle arrowhead. 2: a grey rounded box "SOURCE TOPIC: cdc.sales_db.orders" above a tall grey card of JSON with "before": null, "after" holding id 101, customer_id "C55", quantity 2, price 100.00, status "PENDING", then "op": "c" and "source_ts": 1684579200. 3: a tall white box with a blue header "KAFKA STREAMS APPLICATION" holding, top to bottom, a pale blue pill "KStream<Key, JsonNode>", a funnel icon beside a code box `.filter((k, v) -> v.get("quantity").asInt() > 1)`, the label "stream.filter(quantity > 1)", a calculator icon beside a code box with `.mapValues` computing total = quantity * price and putting "total_amount", the label "stream.mapValues(add total_amount)", and a second "KStream<Key, JsonNode>" pill, joined by vertical blue lines, the lower two ending in triangle arrowheads. 4: a grey box "SINK TOPIC: processed.orders.enriched" above a grey JSON card that adds "total_amount": 200.00 and "processed_ts": 1684579201. 5: a white box with a blue header "DESTINATION: Shipping Service (Consumer)" with a blue and red delivery truck icon, the line consumer.poll(Duration.ofSeconds(1)) and a grey note "-> Order 101: Create Shipment Total Amount: 200.00". Blue triangle arrowheads between columns.

| Clause | Seen in reference 3 | Seen in reference 4 |
|---|---|---|
| Flat, white background, monospace, 16:9 | yes | yes |
| Title text | yes | yes |
| Source box with blue header and the one-row table | yes | yes |
| Elbow line with Kafka logo and "DEBEZIUM & KAFKA CONNECT" | yes | yes |
| Source topic box and the JSON envelope values | yes | yes |
| Streams app box with the two KStream pills | yes | yes |
| Funnel icon and filter code | yes | yes |
| Calculator icon and mapValues code | yes | yes |
| The two step labels | yes | yes |
| Sink topic box and JSON with total_amount and processed_ts | yes | yes |
| Destination box, truck icon, poll line and grey note | yes | yes |
| Blue triangle arrowheads between columns | yes | yes |

Drove (inferred): the `HeaderBox` shape itself (`primitives.tsx:68`), the code and payload panels of the Kafka concept (`site/src/components/stages/kafka-partitions-offsets-groups/boards.tsx`), and left-to-right chains of blue-headed boxes such as "RAW TABLES, BUILD SCHEMA, LIVE SCHEMA" (`site/src/components/stages/batch-elt-warehouse/boards.tsx`), seen in the concept page shot in module 08.

### Reference 5: simplified Kafka pipeline

![Reference 5](figures/06-ref-5-kafka-simplified.jpg)

Image type: simplified left-to-right data flow diagram.

Prompt:

> A clean flat technical data flow diagram on a white background, 16:9, monospace text, title "END-TO-END KAFKA PIPELINE (SIMPLIFIED)" in large black capitals. Five columns. 1: a white box with a blue header "KAFKA PRODUCER" holding a small one-row table. A dark blue line leaves its bottom, turns right and ends in a blue triangle arrowhead at the source topic's JSON card, with "PRODUCE" under its horizontal run. 2: three stacked rounded boxes, a pale grey-blue header "SOURCE TOPIC", a grey box "TOPIC: raw_orders" and a grey JSON card with "order_id": 101, "item": "p99", "quantity": 2, "price": 100.00. 3: a tall white box with a blue header "KAFKA STREAMS APPLICATION" holding a pale blue pill "INPUT STREAM: raw_orders" at the top, a pale blue box "PROCESS: Calculate Total (Qty * Price)" with a worked line (e.g. 2 * 100.00 = 200.00) in the middle, and a pill "OUTPUT STREAM: processed_orders" at the bottom. The pills and the process box are not joined by lines. An arrow labelled "CONSUME" runs from the source JSON card and lands on the process box. 4: the same three-part column with a "SINK TOPIC" header, a grey box "TOPIC: processed_orders" and a grey JSON card with the same fields plus "total_amount": 200.00. A third arrow, labelled "PRODUCE", runs from the process box to the sink card, and a plain arrow runs from the sink card to the consumer. 5: a white box with a blue header "KAFKA CONSUMER / DESTINATION SERVICE (Consumer)", a blue and red delivery truck icon and a grey note: consumer.poll() -> Recv: { order_id: 101, total: 200.00 } Action: Process Order. The lower third of the canvas is empty.

| Clause | Seen in the image |
|---|---|
| Flat, white background, monospace, 16:9 | yes |
| Title text | yes |
| Producer box with blue header and small table | yes |
| Elbow line to the source JSON card, "PRODUCE", triangle arrowhead | yes |
| Source topic header, raw_orders box, JSON values | yes |
| Streams app with input pill, process box, worked line, output pill | yes |
| Streams parts not joined by lines | yes |
| "CONSUME" arrow landing on the process box | yes |
| Sink topic header, processed_orders box, JSON with total_amount | yes |
| "PRODUCE" arrow to the sink card; plain arrow to the consumer | yes (the label renders as "PRODUME") |
| Consumer box, truck icon, grey poll note | yes |
| Lower third empty | yes |

The image also has text errors a reader would notice: a garbled table header, "PEN;ING", the second "PRODUCE" rendered as "PRODUME" and a broken "(e.g." (seen at full size). The prompt does not ask for them. They are a fair reason to redraw such pictures in code.

Drove (inferred): the same blue-header chain as references 3 and 4. Its plainer shape, one process box between two topics, matches the short three-box boards on concept pages.

### Reference 6: Iceberg internal architecture

![Reference 6](figures/06-ref-6-iceberg-internals.jpg)

Image type: layered internals diagram, hand-drawn style.

Prompt:

> A hand-drawn style technical diagram on a white background, 16:9, monospace text with sketchy black outlines. Top left the Apache Iceberg logo, then the title "APACHE ICEBERG INTERNAL ARCHITECTURE" in large black capitals. Inside an outer rounded frame, three stacked rounded bands labelled at left "Catalog Layer", "Metadata Layer" and "Data Layer". Catalog band: a white rounded box with a book and database icon "Iceberg Catalog"; a solid curved arrow labelled "Current" to a blue pill "v2.metadata.json"; a dashed grey arrow to a faded grey pill "v1.metadata.json". Metadata band: pale yellow pills "snap-1.avro (Manifest List)" and "snap-2.avro (Manifest List)" above blue pills "manifest-1.avro (Manifest File)" and "manifest-2.avro (Manifest File)"; snap-2 points to both manifests, snap-1 to manifest-1; a faint dashed arrow runs from v1 to snap-1 and a solid one from v2 to snap-2. Data band: three blue document icons 001.parquet, 002.parquet, 003.parquet; manifest-1 points to the first two, manifest-2 to the third. Thin black hand-drawn arrows with open heads.

| Clause | Seen in the image |
|---|---|
| Hand-drawn style, white, monospace, 16:9 | yes |
| Iceberg logo and title | yes |
| Three bands with the three left labels | yes |
| Catalog box with book and database icon | yes |
| "Current" arrow to blue v2 pill | yes |
| Dashed arrow and faded v1 pill | yes |
| Yellow manifest list pills, blue manifest file pills | yes |
| snap-2 to both manifests, snap-1 to manifest-1 | yes |
| Dashed v1 to snap-1, solid v2 to snap-2 | yes |
| Three parquet document icons and their arrows | yes |
| Thin black arrows with open heads | yes |

Drove: the "Internal architecture" board of the Iceberg concept. Its panel labels match the image word for word: "Catalog Layer", "Metadata Layer", "Data Layer" (`iceberg-one-commit/boards.tsx:297`, `:334`, `:383`). The built board replaces the made-up file names with the ids from a real PyIceberg run, and greys the previous snapshot the way the reference greys v1.

This shot is the second dated sprint-2 capture: its square elbows and its "captured from ..." footnote are gone from the site (see the note above the reference 1 board).

![Built board for reference 6](figures/06-built-iceberg-internals-1440.png)

## Production boards

A second reference, a still of a tiers diagram (`ledger/2026-11-28/user-architecture-reference.jpg`), drove the production board. It is not copied here because it shows a person. AD-1 asks for dashed rounded groups per tier, a large icon with its name under it, left to right, thin arrows, plenty of space and about 10 nodes at most (`playbook/ux-laws.md`, AD-1).

![A built tiers board](figures/06-built-tiers-board-1440.png)

The data shape lives in `site/src/content/arch/types.ts`:

| Field | Meaning |
|---|---|
| `nodes[]` | `id`, `icon`, `name`, `role` (two or three words), `job` (shown on hover, focus and tap), `at` as `[column, row]`, `cards` (source card ids, never shown), optional `failing` for an incident page |
| `edges[]` | `from`, `to`, optional one-word `label`, `kind` of `data`, `control` or `schedule`, optional `sCurve` |
| `tiers[]` | An optional label and the node ids in that tier. A phone stacks tiers in this order, at most 3 nodes per row |
| `workflow[]` | The mechanism in order, lit one by one in the home preview |
| `scale` | The size of company the stack is chosen for, and what to drop below it |
| `endsOnNodes`, `spread`, `group` | Drawing options |

One file per topic sits in `site/src/content/arch/` and `index.ts` collects them. The header comment says nothing in these files is captured from a run: nodes cite source cards, which are never shown on screen (`types.ts:1-3`).

## Logos

- A named product shows its official logo in its own colours (IC-1). A generic part shows a curated colour icon, one icon and one colour per role (IC-2). No logo for something that is not that product (IC-3). All three are in `playbook/ux-laws.md`.
- Logo files are in `site/src/components/icons/marks/`, and `brand-icon.tsx` draws them. Role colours are tokens (`tokens.css:56-68`).
- The rule came from the owner on 2026-11-27, with a shot of the hourly load diagram: official icons, in colour, everywhere an architecture is drawn (`playbook/ux-laws.md`, icons section).
- Tests: `site/tests/unit/arch-icons.test.ts`, `site/tests/unit/architecture-logos.test.ts` and `site/tests/component/static-board-icons.test.tsx`.

## Threads and connectors

The owner rejected the connectors more than once, and each rejection became a rule. The 2026-11-27 rows may be one review seen two ways.

| Date | What the owner saw | Rule | Pointer |
|---|---|---|---|
| 2026-11-26 | Blunt, straight and right-angle relationship lines | Connectors are smooth threads from `proto/thread` | `ledger/lessons.md:36`, `:86-87`; AR-1 |
| 2026-11-27 | Mirrored S waves with big outlined heads and loose labels, drawn to pass a "no ruled line" test | Level boxes join with one slight arc; heads are small and shared; labels sit beside their own line | `ledger/lessons.md:32`; AR-2, AR-3, AR-4 |
| 2026-11-27 | Arrows too symmetric, like a tidal wave (paraphrase) | Space them out, keep them small, let them connect naturally | owner request of 2026-11-27 |

The second rejection is the instructive one. A test had been met by forcing a bend, so the test was rewritten to assert the shape the eye should see. `board-threads.spec.ts` now fails an S between level ends (AR-2). The production tiers board is the one exception: AD-2 allows straight runs or rounded elbows there, as in the owner's reference.

Other connector tests: no wire passes behind a box (AR-5), labels against threads (AR-4), and no ruled connector on any stage (`stage-threads.spec.ts`). Board text is at least 9 px at 390 (`board-text.spec.ts`, AR-11).

## Isometric figures in 3D, eye level and 2D

The owner asked on 2026-11-26 why 2D, 3D and eye level were not kept for everything (owner request of 2026-11-26). The answer is in `playbook/isometric.md`: a figure earns its place only when the reader must see placement or containment. A relation, a decision or a reasoning method reads better flat (section 3).

- The Iceberg block is one model with three cameras, each its own file: `views/iso.ts`, `views/eye.ts`, `views/flat.ts` under `proto/iceberg/iceberg-block/`. A view change edits one file. Switching view keeps the step and the state (`playbook/isometric.md`, section 4).
- The Delta block reuses the Iceberg camera for its solid view (`proto/delta/delta-block/solid.tsx`).
- Line first. The anatomy repo's four-tone solids were weighed and turned down, because fill marks the one live part only (`playbook/isometric.md`, section 1).
- At 390 the 2D view is the default when 3D labels would fall under 9 px (section 4, phone).

Hairline, the `@lucasmarkes/hairline` line-figure library, is installed in `site/package.json` and wrapped in `site/src/components/ui/hairline.tsx` (D-13). Its figures so far live in `taste/figures/`: the partitioned log the owner liked and a Kafka levels page that zooms from one partition to several clusters. No page under `site/src/` imports the wrapper yet (search of `site/src`).

## Archify

Archify was installed for walkthrough-style explainers. The owner judged its output "too plain" on 2026-11-25, so it is restyled or kept to internal docs (`taste/taste.md:27`). No file under `site/src/` uses it.

## Crossing and label tests

| Test | What it proves | Rule |
|---|---|---|
| `site/tests/e2e/board-threads.spec.ts` | No straight or right-angle runs, no S between level ends, labels beside their own threads, no wire behind a box | AR-1, AR-2, AR-4, AR-5 |
| `site/tests/e2e/stage-threads.spec.ts` | No ruled connector on a stage | AR-1 |
| `site/tests/e2e/board-text.spec.ts` | Board text at least 9 px at 390 | AR-11 |
| `site/tests/e2e/arch-tiers.spec.ts`, `site/tests/component/arch-tiers.test.tsx` | The tiers drawing | AD-1 |
| `arch.test.ts`, `arch-rules.test.ts` | No wire behind a box, no store-to-store data edge in the architecture data | AR-5, AR-7 |

A passing test is not the end. Every board shot is still judged on its lines and labels by the design seat (`ledger/lessons.md:32`).
