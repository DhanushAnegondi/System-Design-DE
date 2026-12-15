-- F6 feature stores: the statements scripts/capture_f6.py runs on DuckDB, in order. The page prints each step
-- as written here, less comments (site/tests/component/feature-stores-point-in-time.test.tsx).

-- step: schema
create table payments (payment_id integer, card_id varchar, ts timestamp, is_fraud boolean);
create table card_features (card_id varchar, event_ts timestamp, created_ts timestamp, txn_count_10m integer);
create table serving_log (payment_id integer, card_id varchar, ts timestamp, app_version varchar, txn_count_10m integer);

-- step: materialize
-- The online store as it stands at midnight: the newest version of each card that had been written by then.
create table online_store as
select card_id,
       max(event_ts) as event_ts,
       arg_max(txn_count_10m, event_ts) as txn_count_10m
from card_features
where created_ts < timestamp '2026-12-08 00:00:00'
group by card_id;

-- step: latest_value
select p.payment_id, coalesce(o.txn_count_10m, 0) as txn_count_10m
from payments p
left join online_store o using (card_id)
where p.ts < timestamp '2026-12-08 00:00:00'
order by p.payment_id;

-- step: feast_default
-- Feast's default join: a row whose event time is at or before the label's time, so the payment's own row counts.
select p.payment_id,
       case when p.ts - f.event_ts <= interval 10 minute then f.txn_count_10m else 0 end as txn_count_10m
from payments p
asof left join card_features f
  on p.card_id = f.card_id and p.ts >= f.event_ts
where p.ts < timestamp '2026-12-08 00:00:00'
order by p.payment_id;

-- step: as_of_event
select p.payment_id,
       case when p.ts - f.event_ts <= interval 10 minute then f.txn_count_10m else 0 end as txn_count_10m
from payments p
asof left join card_features f
  on p.card_id = f.card_id and p.ts > f.event_ts
where p.ts < timestamp '2026-12-08 00:00:00'
order by p.payment_id;

-- step: last_written
-- Wrong once rows land out of order or are replayed: the last row written, not the one the store kept.
select p.payment_id,
       case when p.ts - f.event_ts <= interval 10 minute then f.txn_count_10m else 0 end as txn_count_10m
from payments p
asof left join card_features f
  on p.card_id = f.card_id and p.ts >= f.created_ts
where p.ts < timestamp '2026-12-08 00:00:00'
order by p.payment_id;

-- step: as_of_created
-- What the store held: among the rows written by the payment's time, the newest by event time.
select p.payment_id,
       case when p.ts - f.event_ts <= interval 10 minute then f.txn_count_10m else 0 end as txn_count_10m
from payments p
left join card_features f
  on p.card_id = f.card_id and f.created_ts <= p.ts
where p.ts < timestamp '2026-12-08 00:00:00'
qualify row_number() over (partition by p.payment_id order by f.event_ts desc, f.created_ts desc) = 1
order by p.payment_id;

-- step: skew_check
with recomputed as (
  select l.app_version,
         l.txn_count_10m as served,
         case when l.ts - f.event_ts <= interval 10 minute then f.txn_count_10m else 0 end as offline
  from serving_log l
  left join card_features f
    on l.card_id = f.card_id and f.created_ts <= l.ts
  qualify row_number() over (partition by l.payment_id order by f.event_ts desc, f.created_ts desc) = 1
)
select app_version,
       count(*) as reads,
       count(*) filter (where served <> offline) as mismatches
from recomputed
group by app_version
order by app_version;

-- step: freshness
-- Each row's first write: a replay writes a row again, but the value was readable from the first.
with first_write as (
  select event_ts, min(created_ts) as created_ts from card_features group by card_id, event_ts
)
select count(*) as rows_written,
       quantile_disc(date_diff('millisecond', event_ts, created_ts), 0.5) / 1000 as p50_s,
       quantile_disc(date_diff('millisecond', event_ts, created_ts), 0.99) / 1000 as p99_s,
       max(date_diff('millisecond', event_ts, created_ts)) / 1000 as max_s,
       count(*) filter (where created_ts - event_ts <= interval 90 second) as within_90_s
from first_write;
