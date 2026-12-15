-- Rows that differ between the source snapshot and the target's counted rows, counting copies.
with source_rows as (
    select * from source
),

target_rows as (
    -- The load adds these three columns to each row; the source has none of them.
    select * except (_load_id, _extracted_at, counted) from target
    where counted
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
