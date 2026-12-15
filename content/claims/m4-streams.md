# M4 addition: dimension history loaded from a stream

Short addition to the page `dimension-history` (sheet `m4.md`, captured on PostgreSQL). It does not change that
page's claims or capture. Same bike-share station S1, same practice rows.
Status: sheet only. Snowflake does not run here. Card ids are files under `content/sources/<tool>/<slug>.md`.
Stream and task basics are on the CDC page (`cdc.md`); link to it, do not repeat them.

## Claims

| # | The page states | Basis |
|---|---|---|
| 1 | A standard stream on the raw station table gives a task the changed rows since its offset; an update is a `DELETE` record (old values) and an `INSERT` record (new values). | `snowflake--stream-records-dml-changes`, `snowflake--stream-update-is-delete-insert-pair` |
| 2 | The task calls a procedure that does the type 2 and type 1 work in one explicit transaction, so every statement reads the same change records and the offset moves only on commit. | `snowflake--task-explicit-transaction`, `snowflake--stream-explicit-transaction-same-records`, `snowflake--stream-advance-on-commit` |
| 3 | Type 2 takes two statements: close the current version, then insert the new one. The second statement sees what the first did. | our design; `snowflake--read-committed-own-changes` |
| 4 | A DML statement that selects from the stream consumes all of it, so a row we refuse must be written to `held_input` in the same transaction, or it is gone from the stream. | `snowflake--stream-dml-consumes-all`; consequence ours |
| 5 | The version starts at the row's `effective_at`, which the app sets. The task run time is when we saw the change, not when it happened. | our design |
| 6 | Type 1 (name): overwrite on every version of the station. Type 2 (capacity, zone): close and insert, only when a value differs (`IS DISTINCT FROM`). | `azure--scd-types-common`, `azure--scd2-new-rows`; column choice ours |
| 7 | The stream shows the net change between two offsets. If the zone changes on 07-10 and the name on 07-15 before the task runs, the stream holds only the latest row, and the new zone is dated 07-15: two July rides land in the wrong zone. | `snowflake--stream-minimal-set`; consequence is our example, simulation |
| 8 | Running the task more often narrows that window; it does not remove it. To keep each change, have the loader append every change to a log table and put an append-only stream on the log. | our design; `snowflake--stream-append-only-type` |
| 9 | From the log, one run can hold several versions of a station: apply them in `source_version` order, each version ending where the next versioning change starts. | our design; simulation |
| 10 | Accept a record only with a higher `source_version` than the stored one. Same version, same content: no effect. Same version, other content: held. Lower: ignored. A versioning change dated at or before the current version's start: held as `late_change`. | our design (the rules of `m4.md` claims 19 and 21); simulation |
| 11 | Delete: the app marks the station inactive (a soft delete), which closes the current version and adds an inactive one. A hard delete reaches the stream as the old row with no deletion time, so we hold it for a person. | our design; `snowflake--stream-metadata-action` |
| 12 | An unhandled error rolls the transaction back and the offset stays. The next run reads the old offset up to its own start, which can include newer changes. The offset holds only until the stream goes stale: outside the table's retention, which an unread stream extends to at most 14 days by default, the unread changes are lost and the stream is recreated and the dimension reconciled from the full table. A task is suspended after 10 consecutive failed runs by default, so alert on the first failure. | `snowflake--procedure-unhandled-error-rollback`, `snowflake--stream-advance-on-commit`, `snowflake--stream-stale`, `snowflake--stream-retention-extension`, `snowflake--stream-stale-unconsumed-lost`, `snowflake--task-suspend-default-10`; simulation; the alert ours |

## Procedure, in order (illustration, not run; SQL in `dimension-history/streams.tsx`, complete)

Mirror version (standard stream `station_stream` on `raw.stations`). Existing: `dim_station`, `station_state`,
`held_input`, working table `station_batch`. One writer keeps `station_id` filled and unique. One transaction:

0. Guard on the stream: an empty id or two records of one action raises.
1. `station_batch` = one record per station, the `INSERT` one if present, with `HASH(effective_at, name, capacity,
   zone, is_active)` (`snowflake--hash-never-null`); the same value is stored in `station_state` and `held_input`.
2. Insert into `held_input`: hard deletes, equal-version rows with another hash, late versioning changes with a higher
   version (`effective_at <= current.valid_from`).
3. Delete from the batch every older, equal or held record. The rest is accepted.
4. Close, 5. insert, 6. overwrite name on all versions, 7. upsert `station_state` last. Commit.

Change log (append-only stream on `raw.station_changes`; no SQL shown; our design): every change, deletes included, is
an event with the station's next version and an operation. Snowpipe does not keep file order
(`snowflake--snowpipe-load-order-not-guaranteed`). The task queues events in `station_pending` (station, version),
applies only the next contiguous version, keeps higher ones pending and alerts on a gap. A delete is read from the
event's operation and held; a held version keeps later ones waiting. The worked simulation starts with v1 loaded and
delivers v2 and v3 together.

The Snowflake example loads the station dimension only. Rides are looked up after the changes. The shared lock and the
loaded-ride guard are in the PostgreSQL example only.

## Outline

One h2 on the page, under "in production": "The same load from a Snowflake stream". Order: the two statements,
the interactive pair (task after each change / task once after two changes), the log-table fix, held rows and rerun.
Add one practice question to the page's practice section.

## Practice (10 minutes)

Source rows for S1 (version, effective, name, capacity, zone): v1 06-01 Pier 1, 20, Harbor; v2 07-10 Pier 1, 20, Old
Town; v3 07-15 Pier One, 20, Old Town; v4 07-20 Pier One, 24, Old Town. The task has loaded v1. v2 and v3 arrive,
the task runs, then v4 arrives and it runs again. Rides start 07-08 09:00, 07-09 23:59:59, 07-10 00:00, 07-12 09:00,
07-21 09:00.
Question: the versions and July rides by zone, from the mirror table and from the change log.

Worked answer, mirror table (standard stream):

| valid_from | valid_to | Name | Capacity | Zone |
|---|---|---|---|---|
| 06-01 | 07-15 | Pier One | 20 | Harbor |
| 07-15 | 07-20 | Pier One | 20 | Old Town |
| 07-20 | open | Pier One | 24 | Old Town |

Rides at ride time: Harbor 4, Old Town 1.

Worked answer, change log (append-only stream):

| valid_from | valid_to | Name | Capacity | Zone |
|---|---|---|---|---|
| 06-01 | 07-10 | Pier One | 20 | Harbor |
| 07-10 | 07-20 | Pier One | 20 | Old Town |
| 07-20 | open | Pier One | 24 | Old Town |

Rides: Harbor 2, Old Town 3. This matches the PostgreSQL capture's rows (`m4.md` practice).
Edge cases: zone Harbor to Old Town and back before one run: the mirror shows no zone change at all, the log gives
three versions. Running the task again with an empty stream changes nothing. The mirror with the task run after each
change gives the same rows as the log. Rides already loaded when a late change arrives: the `m4.md` rule holds it;
this addition does not model the ride load.

## Simulation plan

The same committed simulation as `cdc.md` (`src/sdde/streamsim.py`, `scripts/simulate_streams.py`,
`data/cdc/streams/simulated.json`, key `scd`); tests in `tests/test_streams_sim.py` with the rows above typed by
hand: mirror once-after-two, mirror after-each, log, A to B to A, stale, conflict, late, soft delete, hard delete
held, failure then retry, empty rerun. Mutation: take `valid_from` from the run time in a copy; a test must fail.
Label on screen: "Simulation of documented Snowflake behaviour. Not run on Snowflake."

## Deep dive

No new links on the page unless there is room under its limit of 10; then add:
https://docs.snowflake.com/en/user-guide/streams-intro

## Production board change (our design; "not captured")

Add one column or variant "Snowflake streams and tasks" to the M4 board:

| From to | Writer | Writes |
|---|---|---|
| Operator web app to stations API | web app calls the API | station edit |
| Stations API to app database (PostgreSQL) | stations API | station row, `source_version + 1`, `effective_at` |
| Stations API to station cache | stations API, after commit | deletes the cached station |
| App database log to change files in S3 | log-based capture service | change files |
| S3 to `raw.station_changes` | Snowpipe load | one row per change |
| `raw.station_changes` to `dim_station`, `station_state`, `held_input` | dimension task, own append-only stream | versions, stored versions and held rows in one transaction |
| `raw.station_changes` to `raw.stations` (only if a mirror is wanted) | mirror task, a second stream | latest row per station |
| Held rows to a person | alert job | notification |
| `dim_station`, `fct_ride` to reporting cache | reporting API, on a cache miss | report result |
| Reporting API to dashboard web app | reporting API | response |

Added: dimension task to `station_pending` (write), `station_pending` to alert job (gap), ride facts (populated
separately) to reporting API. The ride load and its serial-run rule are PostgreSQL only; the board does not claim them.
