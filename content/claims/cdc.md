# CDC claim sheet: change data capture, Snowflake streams and tasks first

Rework of `site/src/content/concepts/cdc-wal-debezium.mdx` (curriculum B2).
Promise (ours, to replace the curriculum line): follow inserts, updates and deletes into current and history tables,
and say what a rerun, a failure and a late change do.
Example: our online shop's orders (the same ids as the old page: 4821, 4822, 4823, plus 4824 and 4825).
Status: sheet only. Nothing here has run. Card ids are files under `content/sources/<tool>/<slug>.md`.
`scripts/check_cards.py` on 2026-11-27: 489 passed, 0 failed.

Words used the same way everywhere: **source table** (the table a stream watches), **change record** (one row a
stream returns), **offset** (the stream's bookmark in the table's history), **consume** (use the stream in a
committed DML statement, which moves the bookmark), **task** (a saved statement Snowflake runs on a schedule or
trigger), **run time** (a time our procedure reads once at its start).

## Old-page facts to keep

| Old fact | Where it goes |
|---|---|
| Asking a table "what changed" cannot find a deleted row | claims 24, 25 |
| Copy the existing rows, then follow changes from a known position | claims 11, 29 |
| Order id is the key; update replaces, delete removes | claims 12, 13 |
| Resume needs the source to still hold the changes (WAL for a slot) | claims 8, 30 |
| A change can arrive twice; the target must end the same | claim 31 |
| A stopped reader makes PostgreSQL keep WAL; watch it | claim 30 |
| Sizing: 12 MiB/s for 15 minutes is 10,800 MiB | claim 30 |
| Previous row values depend on replica identity | claim 32 |
| Debezium names, tombstones, Kafka offsets | removed (user, 2026-11-27) |

## Claims

### Streams

| # | The page states | Basis |
|---|---|---|
| 1 | A Snowflake stream records inserts, updates and deletes made to a table, with details about each change. | `snowflake--stream-records-dml-changes` |
| 2 | The stream holds no table data. It holds an offset and reads changes from the table's version history. | `snowflake--stream-offset-no-data` |
| 3 | Three stream types: standard (inserts, updates, deletes), append-only (inserts only), and insert-only (externally managed Iceberg, some Delta Direct, and external tables). | `snowflake--stream-records-dml-changes`, `snowflake--stream-standard-type`, `snowflake--stream-append-only-type`, `snowflake--stream-insert-only-type` |
| 4 | `METADATA$ACTION` is `INSERT` or `DELETE`. An update shows as two records, a `DELETE` and an `INSERT`, both with `METADATA$ISUPDATE` true. `METADATA$ROW_ID` identifies a row over time (named only; we do not show values). | `snowflake--stream-metadata-action`, `snowflake--stream-update-is-delete-insert-pair`; row id: same page |
| 5 | A standard stream shows the net difference between two points, not every step. A row inserted then deleted does not appear. A row inserted then updated appears once, as an insert with `METADATA$ISUPDATE` false. | `snowflake--stream-minimal-set`, `snowflake--stream-standard-type`, `snowflake--stream-insert-then-update-is-insert` |
| 6 | So a status that came and went between two task runs is not in the stream. | follows from 5; simulation (`paid` on 4821) |
| 7 | Reading the stream with `SELECT` does not move the offset. A committed DML statement that selects from it consumes all of its change data, including rows the statement filtered out or did not use. | `snowflake--stream-select-does-not-advance`, `snowflake--stream-dml-consumes-all`; "filtered out" is our reading of "all of the change data": the page shows `WHERE 0 = 1` consuming |
| 8 | A stream goes stale when its offset falls outside the source table's data retention period. Unconsumed changes are then not readable and the stream must be recreated. | `snowflake--stream-stale`, `snowflake--stream-stale-unconsumed-lost` |
| 9 | If retention is under 14 days and the stream is not consumed, Snowflake extends retention to the offset, by default up to 14 days. | `snowflake--stream-retention-extension` |
| 10 | `CREATE OR REPLACE TABLE` on the source makes its streams stale. | `snowflake--stream-recreated-table-stale` |
| 11 | With `SHOW_INITIAL_ROWS = TRUE`, until the stream is first consumed by a committed DML statement it returns only the rows that existed when the stream was created, with `METADATA$ISUPDATE` false (we show them as `INSERT` records); after that first consumption, it returns subsequent DML changes. | `snowflake--stream-show-initial-rows`; "consumed by a committed DML statement": `snowflake--stream-select-does-not-advance`, `snowflake--stream-dml-consumes-all` |
| 12 | Give each consumer its own stream. | `snowflake--stream-one-per-consumer` |

### Apply with a task

| # | The page states | Basis |
|---|---|---|
| 13 | A standard Snowflake table does not enforce a primary key, so our job checks that the source has one row per order id and stops if not. | `snowflake--constraints-not-enforced`; check is ours |
| 14 | Before the MERGE we keep one record per order id, the `INSERT` one if there is one. An update keeps its new values; a delete stays a delete. If a row is deleted and a new row with the same id is inserted between two runs, the stream shows a `DELETE` and an `INSERT` (both with `METADATA$ISUPDATE` false); keeping the `INSERT` avoids a MERGE conflict and updates `orders_current`, but `orders_history` treats it as an update (the deletion is not recorded, and identical `status` and `amount` add no new history row). | our design; `snowflake--qualify-filters-window`, `snowflake--stream-update-is-delete-insert-pair`, `snowflake--stream-isupdate-meaning`; simulation |
| 15 | By default MERGE raises an error when several source rows make the update or delete of one target row ambiguous. | `snowflake--merge-multiple-source-error` |
| 16 | Duplicate source rows with no match in the target are all inserted; MERGE does not remove them for you. | `snowflake--merge-insert-source-duplicates` |
| 17 | A new task starts suspended; resume it. | `snowflake--task-created-suspended` |
| 18 | `SYSTEM$STREAM_HAS_DATA` in the task's `WHEN` clause skips a run when there is no change data. It can say true for a stream with no records, so the task body must be harmless on empty input. Once true, it stays true until a DML statement consumes the stream. | `snowflake--has-data-skips-task`, `snowflake--has-data-false-positive`, `snowflake--has-data-must-consume` |
| 19 | One instance of a scheduled task runs at a time; a scheduled time that arrives during a run is skipped. | `snowflake--task-one-instance-skips` |
| 20 | To make several statements one unit, the task calls a procedure with `BEGIN TRANSACTION` ... `COMMIT`. Inside it the statements read the same change records. | `snowflake--task-explicit-transaction`, `snowflake--stream-explicit-transaction-same-records` |
| 21 | On commit the offset moves to the transaction's start; otherwise it stays. Changes committed to the source during the run are read next time. | `snowflake--stream-advance-on-commit`; second sentence follows from it |
| 22 | A failed statement does not by itself end a transaction. Our procedure lets the error go unhandled, so the open transaction is rolled back and neither target changes. A DDL statement (such as `CREATE TABLE`) inside the transaction would commit it, so ours has none. | `snowflake--transaction-failed-statement-stays-open`, `snowflake--procedure-unhandled-error-rollback`, `snowflake--transaction-ddl-commits`; design ours; rollback in simulation only |
| 23 | The next run after a failure reads from the old offset up to its own start, so it can hold newer changes too, netted together. It is not a replay of the same input. | follows from 5 and 21; simulation (run 3) |

### Other common setups (tool-neutral)

| # | The page states | Basis |
|---|---|---|
| 24 | Watermark extract: remember the highest "last updated" time or rising key you have read, and next time ask for rows above it. | `azure--adf-watermark-incremental-load` |
| 25 | A row removed from the table is not returned by that query. Use a "deleted" flag that updates the timestamp, or compare full key lists. | our reasoning; capture |
| 26 | A row stamped before the watermark but committed after the read is skipped. Reading again from a little earlier and upserting by key catches it only if the delay is within that overlap. | our design; `postgres--select-never-sees-uncommitted`; capture |
| 27 | Between two reads, only a row's latest values are returned. | our reasoning; capture |
| 28 | Log-based capture reads the database's own change log. In PostgreSQL, logical decoding turns the write-ahead log (WAL) into a stream of changes. | `postgres--logical-decoding-wal` |
| 29 | Start by copying existing rows at a point that matches the change stream. PostgreSQL can export a snapshot when a slot is created through the replication protocol; AWS DMS offers full load plus change capture. | `postgres--logical-exported-snapshot-handoff`, `aws--dms-full-load-and-cdc-phases` |
| 30 | A replication slot makes PostgreSQL keep the WAL it still needs, even with no reader connected. Estimate (assumed 12 MiB/s, 15-minute stop): 10,800 MiB of new WAL (`12 x 900`). | `postgres--replication-slot-retains-wal`, `postgres--max-slot-wal-keep-size`; arithmetic |
| 31 | A logical slot normally sends a change once, but after a crash it can send recent changes again; the reader must cope. | `postgres--logical-slot-once-and-resend`, `postgres--logical-client-handles-repeats` |
| 32 | Replica identity decides what the log records to identify an updated or deleted row. | `postgres--replica-identity-wal` |

When to use each (our guidance, worded as ours):

| Setup | Use when | Not when |
|---|---|---|
| Stream plus task | the changing data is already a Snowflake table and consumers need its changes | you need every intermediate value of a row from a table that is updated in place (keep an append-only change log) |
| Watermark extract | the source gives only query access, has a trustworthy updated column, and hard deletes either do not happen or are handled separately | you need deletes or every change |
| Log-based capture | you need deletes and each logged change from the database, and may configure it | you cannot get log access, or nobody will watch retained log storage |
| Full reload | the table is small and a copy per run is cheap | the table is large or history matters |

## Two shapes of the Snowflake setup

The stream watches a Snowflake table. Something else must bring the app database's changes into Snowflake.

- Shape A, mirror table: a loader keeps `raw.orders` like the source (insert, update, delete in place). A standard
  stream watches it. This is the page's main walkthrough.
- Shape B, change log: a loader appends one row per change (`op`, `source_version`) to `raw.order_changes`. An
  append-only stream watches it; every record is an `INSERT` and the operation is in the data. Deletes and every
  version survive; ordering is yours to enforce.

Late or out-of-order changes (our design, simulation):
- A stream compares table versions, not your event times. If a loader writes older values over newer ones in shape A,
  the stream reports that as an ordinary update. So in shape A the version check belongs in the loader.
- In shape B each change carries a log position, deletes included (written v1, v2 in the examples, column
  `source_version` in the simulation). The apply step keeps the highest per key, update only when it is higher than
  the stored one, and keep a deleted row marked (`is_deleted`) with its version, so an older change cannot bring it
  back. An unseen key whose first record is a delete is stored marked.
- Same key and version with different content in one batch: the run checks first and fails. A later one with an equal
  version is ignored by the MERGE; a check query over the log lists such pairs.

## SQL on screen (illustration; not run on Snowflake)

The committed text is `site/src/components/stages/cdc-wal-debezium/data.tsx` (`SetupSql`, `ProcedureSql`, `TaskSql`,
`ReplaySql`): stream, then a `LANGUAGE SQL` procedure, then the task. Existing: warehouse `etl_wh`, tables
`raw.orders`, `orders_current`, `orders_history`, `history_rejected`. No placeholders.

Procedure `apply_orders`, one explicit transaction; `run_at := SYSDATE()` (`snowflake--sysdate-utc`):

1. Guard on the stream (not the live table): `GROUP BY order_id, METADATA$ACTION HAVING order_id IS NULL OR
   COUNT(*) > 1` raises. One DELETE plus one INSERT passes. The one writer of `raw.orders` keeps ids filled and unique.
2. MERGE `orders_current` over the one-record-per-order query (`QUALIFY`), written out.
3. Time contract (ours): one clock, UTC; each status or amount change is stamped later than the open version; a
   recreated order at or after its latest close. A record that breaks it (or has no `changed_at`) is inserted into
   `history_rejected` and left out of 4 and 5; `orders_current` still takes it.
4. MERGE closes changed or deleted versions. 5. INSERT adds versions for orders with none open.

`orders_history` records observed status/amount changes plus inserts and deletions visible at consumption; a higher
`source_version` with equal status and amount adds no row. Check `orders_current` against the source as of the last
consumed point, on shared columns.

Walkthrough and practice: the procedure is invoked by hand at the shown times with the task suspended; the three
initial rows have `changed_at` 09:00. A scheduled run with a false gate is skipped.

Watermark: under Read Committed the SELECT sees other transactions' changes committed before it begins; a now
committed row is found on the next read if `changed_at >= watermark - overlap`.

Old window: `CHANGES ... AT ... END` for the bounded net window; a new stream at the old point reads to the consuming
transaction's start (`snowflake--stream-range-to-transaction-start`); `STATEMENT` needs a query ID under 14 days
old (`snowflake--time-travel-statement-14-days`).

## Outline

At most 7 h2.

1. The problem. The warehouse copy must follow new, changed and removed orders. A nightly "what has a new timestamp"
   query never hears about the removed one.
2. A stream is a bookmark (claims 1-6, 11): five orders, what the stream shows after one interval. Interactive: step
   run 1, interval, run 2; the net records beside the source's real steps.
3. A task applies it (13-18, 20): the task, the MERGE, current and history tables.
4. Rerun, failure, late (7, 19, 21-23, the late rules): tabs with simulated rows.
5. Other ways to capture changes (24-32): watermark and log-based, each with its captured example, and the table of
   when to use each.
6. In production (senior heading): staleness (8-10), suspended task, cost of the interval, board, checks, when not.
7. Practice, with going deeper links.

### Senior layer
- A task that keeps failing: by default it is suspended after 10 consecutive failed runs
  (`snowflake--task-suspend-after-failures`), and automatic retry is off (`snowflake--task-auto-retry-off`). A
  suspended task consumes nothing, so the stream walks toward stale (8, 9). Alert on task state and the stream's
  `STALE_AFTER`.
- Estimate (assumed: every 5-minute run fails): 10 failures is about 50 minutes to suspension; the clock for
  staleness is days, not minutes.
- Recovery from stale: recreate the stream first, then rebuild `orders_current` from the source table; keep
  `orders_history`, closing the open version of each order that changed or went and adding the current rows. The
  versions between the last consumption and now cannot be rebuilt from the stream (our reading of 8).
- A false `HAS_DATA` positive costs a run. A MERGE over an empty stream changes no rows (our reading; simulation).
- Checks: current table equals the source by key and every column; at most one current history row per order; no
  deleted order still current. Compare per key, not counts.
- Follow-ups: Why not one stream for two tasks? What did you lose between runs? What happens if the loader reloads the
  raw table with `CREATE OR REPLACE`? How would you read an old window again? (Answer to show: if the window is still
  inside the table's Time Travel retention period, create a new stream with `AT` or `BEFORE` using `TIMESTAMP =>`,
  `OFFSET =>` or `STATEMENT =>` (`snowflake--stream-time-travel-past`), or query the table with `CHANGES`,
  which needs change tracking on the table (`snowflake--changes-without-stream`,
  `snowflake--changes-needs-tracking`, `snowflake--changes-beyond-retention`). `AT (STREAM => '<name>')` copies
  another stream's current offset (`snowflake--stream-recreate-at-offset`) and does not rewind a stream that has
  already consumed the window. Applying old changes onto newer targets still needs the version check of shape B.)

## Practice (15 minutes)

`raw.orders` (order_id, status, amount, source_version, changed_at), stream with initial rows. Run 1 at 09:00 loads
(4821, new, 30, v1), (4822, new, 18, v1), (4823, new, 45, v1), all stamped 09:00.
Then: 09:05 4821 to paid (v2); 09:10 4821 to refunded (v3); delete 4822; 09:12 insert 4824 new 12 (v1); 09:15 4824
to paid (v2); 09:16 insert 4825 new 7 (v1); delete 4825. Run 2 at 09:20.
Questions: which records does the stream return, and what do the two targets hold?

Worked answer. Four records:

| order_id | status | amount | METADATA$ACTION | METADATA$ISUPDATE |
|---|---|---|---|---|
| 4821 | new | 30 | DELETE | TRUE |
| 4821 | refunded | 30 | INSERT | TRUE |
| 4822 | new | 18 | DELETE | FALSE |
| 4824 | paid | 12 | INSERT | FALSE |

`orders_current` after run 2: (4821, refunded, 30, v3), (4823, new, 45, v1), (4824, paid, 12, v2).

`orders_history`:

| order_id | status | amount | valid_from | valid_to |
|---|---|---|---|---|
| 4821 | new | 30 | 09:00 | 09:10 |
| 4821 | refunded | 30 | 09:10 | open |
| 4822 | new | 18 | 09:00 | 09:20 (run time) |
| 4823 | new | 45 | 09:00 | open |
| 4824 | paid | 12 | 09:15 | open |

Not recorded anywhere: 4821 paid, 4824 new, 4825.

Run 3 (second step): 09:25 4823 to paid (v2). The 09:30 run fails after the first MERGE: both targets and the offset
stay. 09:32 4823 to shipped (v3). The 09:35 run succeeds. The stream shows 4823 new (DELETE) and shipped (INSERT).
Current: 4823 shipped, v3. History: 4823 new 09:00 to 09:32, shipped from 09:32. `paid` is not recorded. Six history
rows in all. Running again: stream empty, nothing changes.

Shape B (third step). Targets start (4821, new, v1), (4822, new, v1). Batches: run 1: 4821 paid v2, 4821 refunded v3.
Run 2: 4821 paid v2 again; 4822 delete v2. Run 3: 4822 paid v1. Answer: run 1 applies v3; run 2 ignores the 4821
resend and marks 4822 deleted at v2; run 3 ignores v1. Final: 4821 refunded v3; 4822 deleted v2. With a real
`DELETE` instead of the mark, run 3 would insert 4822 again.

Edge cases the simulation also covers: delete and reinsert of one id in one interval (two records, `ISUPDATE` false,
the insert wins in `orders_current`; `orders_history` does not record the deletion); duplicate source key (run stops); A to B to A between runs.

## Simulation and capture plan

Simulation of documented Snowflake behaviour. Never labelled "captured". On screen: "Simulation of the behaviour in
Snowflake's documentation. Not run on Snowflake."

- `src/sdde/streamsim.py`: a table of rows with a hidden row identity; offset = a saved copy; stream = difference by
  row identity between the saved copy and the table at transaction start; update = DELETE plus INSERT with
  `ISUPDATE`; commit moves the offset; error leaves offset and targets.
- `scripts/simulate_streams.py` writes `data/cdc/streams/simulated.json` (also used by `m4-streams.md`).
- `tests/test_streams_sim.py`: the rows above typed by hand, per key, non-empty; net rules of claim 5; select does
  not advance; a filtered DML consumes all; failure leaves offset; empty rerun; shape B stale, duplicate, unseen
  delete, tie. Mutation: advance the offset on failure in a copy, the run 3 test must fail.
- Not modelled: false positives, staleness, row id values, concurrent sessions. Say so on screen.

Real run, PostgreSQL (compose service `cdc-postgres`, `postgres:19`, already `wal_level=logical`):
- `sql/cdc/methods/*.sql`, `scripts/capture_cdc_methods.py`, `data/cdc/methods/captured/capture.json`,
  `tests/test_cdc_methods.py`. No Debezium, no Kafka.
- Watermark: seed 3 orders; update one twice, delete one; the extract returns one row with its last values, and
  nothing for the delete. Two sessions: A inserts 4824 stamped 10:00:00 and holds; B inserts 4825 stamped 10:00:05
  and commits; extract (sees 4825, watermark 10:00:05); A commits; next extract returns nothing; the same extract
  from 5 seconds earlier with upsert by key finds 4824 (use `>=`).
- Log: a `test_decoding` slot; the same inserts, updates and delete; `pg_logical_slot_peek_changes` twice (same
  lines), then `get` and `get` (second empty) (`postgres--logical-get-changes-consumes`); drop the slot.
  Assert operation and key per line, not LSN values.

## Deep dive (10 links)
1. https://docs.snowflake.com/en/user-guide/streams-intro
2. https://docs.snowflake.com/en/user-guide/streams-examples
3. https://docs.snowflake.com/en/sql-reference/sql/create-stream
4. https://docs.snowflake.com/en/user-guide/tasks-intro
5. https://docs.snowflake.com/en/sql-reference/functions/system_stream_has_data
6. https://docs.snowflake.com/en/sql-reference/sql/merge
7. https://docs.snowflake.com/en/sql-reference/transactions
8. https://www.postgresql.org/docs/19/logicaldecoding-explanation.html
9. https://www.postgresql.org/docs/19/logicaldecoding-example.html
10. https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html

## Production board (our design; flow only, "not captured")

Service names are examples of a role, not a claim about the service.

| From to | Writer | Writes |
|---|---|---|
| Shopper to web app to orders API (Lambda or a service) | web app calls the API | the request |
| Orders API to app database (PostgreSQL) | orders API | order rows |
| Orders API to cache (Redis) | orders API, after the database commit | deletes the cached order; reads refill it |
| App database log to change files in S3 | log-based capture service (for example AWS DMS) | change files (`aws--dms-s3-target-change-files`) |
| S3 to `raw.order_changes` | Snowpipe load | one row per change (shape B) |
| `raw.order_changes` to `raw.orders` and `raw.order_versions` | mirror task, own append-only stream; in one transaction skips positions at or below the stored one, deletes or upserts the row, stores the position (also for an unseen delete) | mirror rows (physical deletes) and highest applied log position per order id |
| `raw.orders` to `orders_current` and `orders_history` | apply task, with its own standard stream | both targets in one transaction |
| `orders_current` to reporting cache | reporting API, on a cache miss | query result with an expiry |
| Reporting API to dashboard web app | reporting API | response |
| Task history to alerting | monitoring job | alert on failed or suspended task and stream staleness |

A smaller setup: a scheduled Lambda does a watermark extract into the mirror; label that it cannot see hard deletes.
A shop whose consumers only need current rows can stop at the mirror.

## Needs a decision
1. Slug `cdc-wal-debezium` still names the tool. Proposed: `change-data-capture` (curriculum title "Change data
   capture"), with links and tests updated.
2. The board names AWS DMS as one log-based capture service. If "or some" excludes it, keep only the role name.
3. The old Debezium capture (`scripts/capture_cdc.py`, its data and diagrams) becomes unused by this page; delete or
   keep is the lead's call.
