-- Order ids held on one side only. Returns the failing rows; no rows means the keys match.
with missing as (
    select order_id from source
    except
    select order_id from target
),

unexpected as (
    select order_id from target
    except
    select order_id from source
)

select
    'missing_in_target' as side,
    order_id,
    status,
    amount
from source
where order_id in (select order_id from missing)
union all
select
    'unexpected_in_target' as side,
    order_id,
    status,
    amount
from target
where order_id in (select order_id from unexpected)
order by side, order_id
