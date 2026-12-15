# Roadmap

What the course still needs, in the order to build it. Each run should take the next items from the top, finish them
to the definition of done below, and tick them off here in the same commit that merges them.

Status on 2026-12-15: 119 topics live. Recently added: OLAP engines, feature stores, log-based CDC, deduplicating
1M events/s, top-K and quantiles, HyperLogLog distinct counts, and the music-streaming product model.

## 1. Next topics

IDs follow the curriculum letter scheme (H/A storage, B ingestion, M modeling, C streaming, D quality, E/F platform,
Q method, G/J questions, P patterns). Size: S is one stage and about 1,200 words, M is a full concept page, L needs a
new capture environment or several systems compared.

### Wave 1: finish the core (P0/P1)

| # | ID | Slug | Title | Type | Size | Depends on |
|---|---|---|---|---|---|---|
| 1 | G20 | `top-k-trending` | Top-K trending | question | M | P33 |
| 2 | H6 | `consistency-and-quorums` | Consistency models, quorums, CAP and PACELC | concept | M | H1 |
| 3 | D9 | `schema-registry-compatibility` | Schema registry and compatibility modes | concept | S | B9 |
| 4 | E7 | `cloud-warehouse-internals` | Warehouse engines compared: Snowflake, BigQuery, Redshift, Databricks SQL | concept | L | E4 |
| 5 | B10 | `dbt-models-and-incremental-builds` | dbt: the ref graph, materializations and incremental models | concept | M | |
| 6 | E8 | `platform-cost-model` | What a data platform costs | concept | M | |
| 7 | F8 | `embedding-pipelines-and-vector-indexes` | Embedding pipelines and vector indexes | concept | M | |
| 8 | D8 | `testing-data-pipelines` | Testing pipelines: unit, contract, data diff and CI | concept | M | D2 |

### Wave 2 (P1)

| ID | Slug | Title | Type | Size |
|---|---|---|---|---|
| E9 | `multi-region-and-disaster-recovery` | Multi-region data and disaster recovery | concept | L |
| C8 | `kafka-retention-compaction-tiered-storage` | Kafka retention, log compaction and tiered storage | concept | M |
| C10 | `queues-vs-logs` | Queues or logs: SQS, Pub/Sub, Kinesis and Kafka | concept | S |
| H9 | `lsm-trees-and-b-trees` | Storage engines: LSM tree and B-tree | concept | M |
| H7 | `time-clocks-and-ordering` | Clocks and ordering | concept | M |
| F7 | `serving-to-applications` | Serving data to applications: caches, reverse ETL and APIs | concept | M |
| G23 | `search-index-pipeline` | Keep a search index in sync | question | M |
| G24 | `regulated-data-lake-bank` | A data lake for a bank | question | M |
| G22 | `metrics-platform` | Internal metrics / time-series platform | question | M |
| G26 | `cdc-slot-filled-the-disk` | A CDC slot filled the database disk | troubleshooting | S |
| Q3 | `mock-interview-walkthrough` | A full mock interview, minute by minute | concept | M |

### Wave 3 (P2)

H8 `consistent-hashing-and-rebalancing`, A9 `columnar-encodings-and-vectorized-execution`,
B11 `api-extraction-at-scale`, C9 `backpressure-and-flow-control`, E10 `data-mesh-and-ownership`,
F9 `training-data-versioning`, G25 `geospatial-surge-pricing`, G27 `consumer-rebalance-storm`,
Q4 `reference-numbers`.

Change data capture pages use PostgreSQL logical decoding (pgoutput) with a small consumer. Debezium stays out of
the course (`site/tests/component/no-debezium.test.tsx`).

## 2. Structure

1. Add `requires` and `paths` to `content/curriculum.yaml`. Give the home page beginner and interview paths with
   their own Start buttons, and take Patterns out of the linear Start walk.
2. Retitle B2 to say it teaches Snowflake streams, and link it to the log-based CDC page.
3. Narrow A6 to table-format partitioning (hidden partitioning, evolution, liquid clustering, including the
   writer-support caveat for liquid clustering). Move its Kafka part to C1b and its Spark part to B7.
4. Give each page in the layout and monitoring overlap clusters one owner question. Fold P30 and both halves of P31
   into D5 and D7.
5. Move I1 before G1/G4. Order streaming as C1, C1b, C2, C3, C4, C5, C6, C7.
6. Make E5 the security hub over P21–P24, and D2 the publish hub over P07, P10 and P11.
7. Fix `status` for built pages still marked `planned`. Add `patterns` to the home page groups.
8. Label every question with a level and a time box. Check that each question's concept prerequisites exist.

## 3. Known issues

- **Page height:** 51 pages are taller than 11,000 px at 390 px width. The tallest are dimension-history (about
  21,200 px), cdc-wal-debezium (18,700) and the hourly orders load (17,500). Shorten them without hiding core
  content. The list comes from measuring a fresh build.
- **Replays:** the G1/G4 replay still appends the first load and drops excluded orders, while the pages teach
  upsert-from-first-load and keep-with-flag. Recapture it, then remove the caveats. The Delta page still shows the
  old 149/154 backfill: align it with G1's keep-and-mark design.
- **Small content items:** P18 has a stale capture case name (`retry_of_0200_at_0250`). P30 uses create-time stamps
  where the page names LogAppendTime. P26's bloom and rewrite-all claims have no run behind them. A7 "unpartitioned
  means no shuffle" needs an Iceberg-source card. A5 needs a quotable doc for the Delta partition-column rewrite. P25
  should say "about 1,200" buffers, and its test needs a tolerance. M5's parallel vault-load claim needs an
  authoritative Data Vault source, or the claim goes.
- **Layout:** the sticky phone header is 86.5 px at 360 px (limit 76). The Kafka icon is invisible in dark mode outside
  the map. The Hudi logo is missing.
- **Tests:** 11 Playwright specs were already failing before this round (kafka, modeling-method, partitioning,
  query-lab, schema-explorer, stage-bar, iceberg boards). `tests/tools/test_check_table.py` skips without a local
  `catalog.db`; it should build its own catalog in a temp directory. 33 files still carry file-level
  `# pyright: report…=false` headers for pyarrow and Kafka.
- **Captures:** the capture scripts share one Docker project name and port 55436, so parallel captures stop each
  other's containers. Derive the name and port from the checkout path, or take a lock.
- **Registries:** overwrite-partition-or-table and idempotency-keys cite `aws--lambda-web-api` on their boards, but
  their registries don't list it. Add a test that catches board citations missing from a registry.
- **Bundle size:** the shared JS is 140 KB against a 110 KB target. React and Next.js alone are about 129 KB, so the
  target can't be met on this stack.

## 4. Definition of done for a topic

A topic merges only when all of this holds:

- Every fact on the page is in `content/claims/<id>.md` with its source: a paper, a source card or a run.
- Every engine claim has a source card in `content/sources/`, and `scripts/check_cards.py` passes it online.
- The capture is seeded and committed, a rerun gives a byte-identical file, and a mutated capture fails the tests.
- The curriculum row has the next contiguous `ord`. The registry lists cards in citation order.
- The page has at most 7 `h2`, 3 to 5 practice questions with hidden answers, no `<sup>`, no sentence of six or more
  words repeated, external links only in the Deep dive (10 or fewer), and is under 11,000 px at 390 px width.
- Numbers shown on the page are computed from the rounded values the page shows.
- A strict technical review finds no remaining wrong or missing-critical item. Fixes get a short re-check before
  merging.
- All gates pass on the merged branch:

```bash
uv run ruff check . && uv run pyright
uv run pytest -q
uv run python scripts/check_cards.py        # online; fills .cache/cards for check_site
uv run python scripts/site_data.py
cd site && npm run lint && npm run typecheck && npm run lint:tokens
npx vitest run && npm run build
cd .. && uv run python scripts/check_site.py   # 0 problems
```

## 5. Making runs faster

- Build each wave from this file: one branch per topic, from the current `main`.
- Use a sibling page as the template: `hyperloglog-distinct-counts` for a concept, `ad-click-aggregation` or
  `payment-fraud-signals` for a question.
- Run the full test suites before calling a topic done. Several cross-cutting tests (provenance wording, sources list,
  architecture layout, curriculum counts) fail only in the full run.
- After hand-resolving a merge conflict, run lint, build and the architecture tests before committing.
- Run Python lint and type checks as well as the site tests.
