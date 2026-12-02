-- Rows that differ between the source snapshot and the target, counting copies.
with source_rows as (
    select * from source
),

target_rows as (
    -- The load stamps these two columns on each row; the source has neither.
    select * except (_load_id, _extracted_at) from target
),

missing_rows as (
    select * from source_rows
    except all
    select * from target_rows
),

extra_rows as (
    select * from target_rows
    except all
    select * from source_rows
)

select
    'missing_in_target' as side,
    order_id,
    status,
    amount,
    updated_at
from missing_rows
union all
select
    'extra_in_target' as side,
    order_id,
    status,
    amount,
    updated_at
from extra_rows
order by side, order_id, updated_at
