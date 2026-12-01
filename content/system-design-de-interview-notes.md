# DE system design interview - notes

Source: Afaq Ahmad (Databricks solutions architect), "Data Engineering System Design Interview" (YouTube r58Cf_kc_bY, ~2h19m). Notes built from the video's captions, timestamps in `[h:mm]` are approximate.

## Core message
- Candidates fail this round from lack of **structure**, not lack of tool knowledge. The round tests how you handle ambiguity: there is no single correct answer, only justified trade-offs. [0:00]
- Interviewer changes constraints mid-way (volume becomes 10x, SLA goes from 1 day to 10 min, a source turns unreliable) to see if your reasoning holds.
- SWE system design prep (URL shortener, Twitter feed) does not transfer. DE topics: ingestion, modeling, batch vs streaming, schema evolution, idempotency, backfills, cost and scale.
- Interviewers go **wide then zoom**: broad question first, then drill into 2-3 of the six steps.
- Winners: slow down, ask questions, say trade-offs out loud. Losers: jump to Airflow/Kafka/Spark boxes, design only the happy path.

## The six-step framework (same for every question)
1. Requirements gathering
2. Pipeline design
3. Data modeling
4. Storage and file formats
5. Data quality and observability
6. Scalability, backfills, data ops

---

## 1. Requirements gathering (spend ~5 min, no boxes yet)
**Functional - what must it do?** Ask who / what / how.
- **Who** consumes it: marketing analyst on SQL (batch), ML team feeding a feature store (streaming), product team on live metrics (streaming). The answer changes the architecture.
- **What** they need: aggregates, raw events, or historical snapshots.
- **How** they access it: SQL, BI tool (Tableau/Power BI), REST API.
- Worked example: purchase funnel (home -> search -> view -> add to cart -> purchase) with drop-off per stage (100K -> 60K -> 30K -> 10K -> 4K), sliced by user type (new/returning, free/paid) and device (desktop vs mobile conversion 2% vs 6% hints at a broken checkout). Functional requirement = funnel metrics, daily granularity, segmented by dimensions, read in Tableau.

**Non-functional - how must it behave?** Four areas:
- **Latency SLA**: 1 hour fine -> batch; under 1 minute -> streaming (cost, complexity, ops all go up).
- **Volume**: 1 GB/day can use Pandas/Polars; TB-PB needs Spark plus partitioning/bucketing/liquid clustering.
- **Availability**: tolerable downtime (e.g. 10 min during deploy).
- **Retention**: keep forever, or archive after 90 days to cut cost.

Same vague prompt, two designs:
- Scenario A (marketing, hourly refresh, Tableau): Spark + Airflow + Delta, fact/dim model, no streaming.
- Scenario B (ML recs, seconds): Kafka + Flink/Spark Structured Streaming + Delta + online feature store.

### Back-of-the-envelope estimation (most candidates skip it)
Agree each assumption with the interviewer; treat it as a conversation.

Example (scenario A):
- 5M DAU x 2 sessions x 30 events = **300M events/day**
- 1 event = 1 JSON, ~700 bytes -> **210 GB/day**, **6.3 TB/month**
- 12 months bronze = ~75 TB raw; Parquet/Delta compression 2-5x -> **15-38 TB**
- Decisions the math forces: Spark not Pandas/Polars; Parquet/Delta; partition by event date (YYYYMMDD) so hourly jobs scan only needed data; Airflow-scheduled batch; **no Kafka/Flink**.

---

## 2. Pipeline design
### Batch (runs ~90% of pipelines; cost matters more than latency)
- Stack: Spark + Airflow/Prefect/Dagster.
- Pattern: source -> extract -> object storage (S3/ADLS) -> bronze -> silver -> gold -> dashboard.
- Example: Airflow DAG at 2 am pulls from Postgres -> bronze; Spark cleans -> silver; aggregates by product/region -> gold; Tableau fresh by 6 am.

### Streaming (latency under a minute: real-time dashboards, fraud, event-driven)
- Stack: Kafka (ingest + buffer) -> Spark Structured Streaming or Flink -> Delta Lake (history) + serving layer (Redis / DynamoDB / Cassandra).
- Kafka decouples producers from consumers; retention is configurable; consumers read at their own pace via **offsets**.
- Example: ride-completed event -> Kafka -> Spark enriches with driver metadata, keeps running total -> writes earnings to Redis -> driver app reads it.

### Lambda architecture
- Data splits into a **batch layer** (historical) and a **speed layer** (real time); both feed a serving layer.
- Ride-hailing example on AWS: app event -> MSK (managed Kafka). Two independent consumer groups:
  - Speed: Flink reads in ms, computes surge pricing and driver ETA, writes to ElastiCache.
  - Batch: Kinesis Data Firehose buffers and flushes raw events to S3 (does no processing, unaffected if Flink is down) -> Airflow nightly -> EMR (managed Spark) bronze/silver/gold for questions like "which zones peak Friday 6-9 pm".
- Why both: real-time is current but noisy with no history; batch is accurate but stale. Surge estimate combines both (live 1.8x in Bandra + historical Friday avg 2.1x).

### Kappa architecture
- One streaming path for everything; **Kafka is the storage** (long retention).
- Reprocess by creating a new consumer group, pointing it at the offset from N weeks ago, replaying through the same pipeline, then swapping output once caught up. One codebase.
- Limits: reprocessing 6 months needs 6 months of Kafka retention (expensive), and replay through a stream processor is much slower than a parallel Spark batch read.
- Reality: most firms land data in both Kafka and S3/ADLS = **lakehouse** approach (video leaves this as homework).

---

## 3. Data modeling
Interviewers push back: why not denormalize? what happens when a dimension changes? how does it scale?

### Medallion architecture
- **Bronze**: raw, as-is (JSON dumps, CDC logs, API responses). No cleaning. Immutable source of truth, enables reprocessing.
- **Silver**: cleaned and structured. Parse, enforce schema, dedupe, type-cast. Fact and dim tables live here. Trusted source for analysts/engineers.
- **Gold**: pre-aggregated, pre-joined metrics for direct querying, no complex joins.
- Spotify example: bronze = song-played JSON (schema shifts across app versions, nulls, dupes); silver = `fact_stream` + `dim_song`; gold = `daily_artist_streams` (artist, date, total streams, unique listeners).

### Star schema vs OBT (one big table)
- Star: separate facts and dims. Normalized, easy to maintain, BI tools like it, strong with good join indexing. A category rename ("clothes" -> "apparel") is a one-row update.
- OBT: pre-join everything into one wide table. Fast for known, repeated queries (e.g. revenue by region and category, last 30 days, 20 people hitting it); no shuffles. Downside: the rename touches millions of duplicated rows; updates become painful across many dimensions.
- Be able to justify the choice by real-world impact.

### Slowly changing dimensions
- Scenario: user upgrades free -> premium.
- **SCD1**: overwrite. Simple, history lost (cannot answer "how many free users 6 months ago").
- **SCD2**: keep both rows. Close old row by setting `valid_to`, insert new row with `valid_to = NULL` (current). Lets you query state at any point in time. Standard where history matters (tier, plan, geography).
- SCD3 is named in the list but not explained in the video (it keeps a previous-value column).

### Partitioning / optimization
- Default: partition by **event date** (time-series queries nearly always filter by date).
- If ~80% of queries filter on country/region, add it as a secondary partition key.
- Problem: partition column is fixed up front; if query patterns change, you must rewrite the dataset.
- **Liquid clustering** (Databricks): dynamically reorganizes on chosen columns (e.g. date + region); change the clustering columns later with no full rewrite.

---

## 4. Storage and file formats
Example: 200 columns, 1B rows, query reads 3 columns. CSV (row) reads everything; Parquet (columnar) reads under 2%.

### File formats
- **Parquet** (columnar): default for analytics, read-heavy. **Column pruning** skips unneeded columns; per-file statistics let the engine skip whole files that fail the filter.
- **Avro** (row): write-heavy and streaming; each event serialized as one complete row and written immediately. Columnar formats must batch rows and reorganize by column first, which is bad for thousands of events arriving per second.
- ORC and CSV mentioned as other columnar / row formats.

### Why raw Parquet on S3 is not enough, and why Delta / Iceberg / Hudi
- No **ACID**: two Spark jobs writing the same table can silently overwrite each other.
- No **schema enforcement**: a string can land in an int column until something downstream breaks.
- **Small files problem**: streaming writes thousands of KB-sized files; open/close IO overhead slows queries.
- Open table formats give: ACID transactions, safe multiple writers, **time travel**, **schema evolution**, `OPTIMIZE` compaction of small files into large ones.

### Relational vs non-relational
- Relational: structured data, clear relationships, strong consistency/ACID, complex queries.
- Non-relational: flexible or rapidly changing schema, semi/unstructured data (logs, social, IoT), trade strict consistency for speed and availability.

---

## 5. Data quality and observability
Assume nothing: sources change silently, fields go null, row counts drop, and a pipeline can "succeed" while writing bad data.

### Five quality dimensions (map every check to one)
1. **Completeness**: all data present (10M rows expected, got 7.5M; email 40% null).
2. **Accuracy**: values correct (order amount -500; delivery before order).
3. **Consistency**: systems agree (orders say $2M revenue, payments say $1.8M).
4. **Freshness**: data current vs SLA (daily dashboard last updated 3 days ago).
5. **Uniqueness**: no duplicates (retry after timeout wrote the batch twice, metrics inflated).

### Data contracts (shift quality left)
- Formal agreement between producer (e.g. microservice) and consumer (your pipeline): schema, types, required fields, allowed values, plus versioned migrations with notice (example: 2 weeks for V1 -> V2).
- Breaking the contract is flagged **before** data reaches bronze.
- Enforced with a schema registry (Avro + Confluent Schema Registry) and validation tools (Great Expectations style).

### Pipeline observability
- Did the DAG run, fail, how long? (3 h instead of 40 min means volume spike or undersized cluster.)
- Tools: Airflow/Prefect/Dagster built-in metrics, Datadog, CloudWatch.
- Also testing, monitoring, alerting, SLAs.

---

## 6. Resilience: idempotency, backfills, schema evolution
### Idempotency ("the golden rule")
- Same input run once or five times gives identical output; no duplicates, no gaps. Needs deliberate design.
- Tactic: **MERGE** (upsert) instead of INSERT for incremental loads.

### Backfills
- Re-run over already-processed history. Two scenarios: a logic bug (delivery duration used `created_at` instead of `dispatched_at`, wrong for 3 months) and a changed business definition (exclude orders cancelled within 24 h).
- Approach: fix code, then **overwrite affected partitions** (e.g. 2026-01-01 to 2026-04-01). With Delta/Iceberg the write is atomic: whole partition replaced or nothing changes, so consumers never see partial data.

### Schema evolution
- Upstream adds a column (`discount_code`), renames one (`user_location` -> `device_location`), or silently changes int -> string.
- Rule: **flexible at bronze, strict at silver and gold**. Bronze accepts everything (Delta `mergeSchema` absorbs new columns, schema-on-read). New columns reach silver only when the code explicitly maps and validates them.

### Also mentioned
- Handling 10x load, graceful failure handling, deploying without taking production down.

---

## Worked interview: real-time analytics for a food-delivery platform (Uber Eats / Swiggy / Zomato)
Prompt: track order events and delivery metrics; real-time operational dashboard for restaurant partners; daily aggregated reports for executives.

**Requirements gathered**
- Users: restaurant partners (live) and executives/finance (daily).
- SLA: restaurants within 2 minutes end to end; executives daily batch.
- Volume: 5M orders/day, peak 500K orders/hour (7-9 pm).
- Six event types: order placed, restaurant confirmed, driver assigned, driver picked up, driver delivered, order cancelled.
- Retention: 2 years analytics, 90 days real-time serving.

**Estimates**
- 5M x 6 = **30M events/day** -> ~350 events/s average; peak 500K x 6 = 3M/h -> ~833 events/s. Easy for a 3-broker Kafka cluster; 6-12 partitions enough for Spark consumers.
- 1 KB/event -> 30 GB/day -> ~22 TB over 2 years raw; 2-5x compression -> **4-11 TB**. Trivial for S3/ADLS.
- Redis: 50K active restaurants x ~1 KB of 10-15 precomputed fields = **~50 MB**. One instance holds it in memory.
- Conclusion: moderate scale, nothing exotic needed.

**Pipeline**: one platform, one source of truth (the Kafka event stream), two shaped views = **Lambda-style**.
- Path A (streaming): Kafka partitioned by `restaurant_id` (ordering per restaurant) -> Spark Structured Streaming computes running metrics -> NoSQL/Redis -> live restaurant dashboard.
- Path B (batch): Kafka -> (MSK + Firehose on AWS) -> S3/ADLS raw Parquet bronze -> silver -> gold -> executive daily dashboard.

**Likely deep-dive topics** (prepare what you have actually used)
- Kafka: exactly-once vs at-least-once, partitioning strategy, retention, log compaction, watermarking, late-arriving data.
- Spark: internals, AQE, query plans, shuffle, join strategies, partitioning/bucketing/Z-order/liquid clustering.

**Modeling**
- Bronze: raw JSON events, immutable.
- Silver: `fact_orders` (order_id, restaurant_id, driver_id, customer_id, placed/delivered/cancelled timestamps, total_amount, delivery_duration), `dim_restaurants`, `dim_drivers`; partition or liquid-cluster by order date. Could add fact_payments, fact_subscriptions, dim_food_items.
- Gold: daily restaurant metrics for the executive report; live metrics served from the streaming path.
- Parquet landing, Delta from bronze onward.

**Data quality at each layer**
- Ingest: data contract at the schema registry rejects malformed records.
- Bronze: `event_type` in valid set; `(order_id, event_type)` not duplicated (log, do not drop); `customer_id` not null.
- Silver: null checks; **referential integrity** (every `fact_orders.restaurant_id` exists in `dim_restaurants`); business rule delivery duration 1-180 min; time order (picked_up after placed, delivered after picked_up); volume check vs 7-day rolling average.
- Gold: cancellation rate in 0-100%; average delivery minutes positive and plausible (threshold set by business).

**Ops**: backfill strategy for a given date range, idempotency (non-negotiable), schema evolution (bronze schema-on-read, silver/gold strict with mergeSchema for deliberate additions).

---

## Interview tactics checklist
- Open with "I'd like to ask a few clarifying questions"; interviewers expect it and note it when you skip it.
- Ask: who, what, how, latency SLA, volume, availability, retention, event types.
- Do the numbers with the interviewer and let them drive what you choose or rule out.
- State the architecture decision and why (batch vs stream, Lambda vs Kappa, OBT vs star), and the cost of the alternative.
- Walk through failure modes: reruns, late data, schema changes, bad data.
- Cover as many of the six steps as time allows (45 min); showing structure matters more than depth everywhere.
- Revise the tools on your resume (Kafka, Spark, Delta/Databricks) well enough to defend them.

## Gaps in the video worth your own reading
- SCD3 and SCD2 implementation (MERGE pattern).
- Exactly-once semantics, late data, watermarks (named, not explained).
- Lakehouse architecture (assigned as homework).
- Delta Lake internals (he points to his separate 5-hour video).
- Orchestration tool comparison (Airflow/Prefect/Dagster/Mage) was listed, not compared.
