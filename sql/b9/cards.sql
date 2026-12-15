-- B9 log-based CDC: the sink that scripts/capture_b9.py runs on DuckDB over the decoded changes, batch by batch.
-- The page prints each step as written here, less comments (site/tests/component/log-based-cdc.test.tsx).

-- step: schema
-- The columns the first copy found. A column that arrives later is added by add_column before its batch.
create table changes (
  batch integer, commit_lsn ubigint, seq integer, op varchar, u_filled varchar,
  order_id varchar, customer_id varchar, amount decimal(10, 2), currency varchar, status varchar, invoice varchar
);
create table orders (
  order_id varchar primary key, customer_id varchar, amount decimal(10, 2), currency varchar, status varchar,
  invoice varchar, deleted boolean, commit_lsn ubigint
);

-- step: add_column
-- A Relation message or a copy with a column the target lacks: both tables gain it before the batch is written.
alter table changes add column {column} varchar;
alter table orders add column {column} varchar;

-- step: latest
-- One row per key: its last change after the batch's last TRUNCATE. The consumer has already filled each 'u'.
create or replace temp table latest as
select * exclude (batch, seq, op, u_filled), op = 'delete' as deleted
from changes
where batch = $batch and op <> 'truncate'
  and (commit_lsn, seq) > (
    select coalesce(max((commit_lsn, seq)), (0, 0)) from changes where batch = $batch and op = 'truncate'
  )
qualify row_number() over (partition by order_id order by commit_lsn desc, seq desc) = 1;

-- step: merge
merge into orders t
using latest s
on t.order_id = s.order_id
when matched and s.commit_lsn <= t.commit_lsn then do nothing
when matched and s.deleted then update set deleted = true, commit_lsn = s.commit_lsn
when matched then update by name
when not matched and not s.deleted then insert by name;

-- step: truncate
-- A TRUNCATE in the batch: every live row written before it is flagged deleted at its commit LSN.
update orders t
set deleted = true, commit_lsn = c.commit_lsn
from (select max(commit_lsn) as commit_lsn from changes where batch = $batch and op = 'truncate') c
where not t.deleted and t.commit_lsn < c.commit_lsn;

-- step: reconcile
-- After a new snapshot: a live key it did not return was deleted while nothing read the slot.
update orders t
set deleted = true, commit_lsn = $snapshot_lsn
where not t.deleted
  and t.order_id not in (select order_id from changes where batch = $batch);
