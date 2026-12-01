-- Rows, distinct orders and money on each side. The two result rows should be equal.
select
    'source' as side,
    count(*) as row_count,
    count(distinct order_id) as order_count,
    coalesce(sum(amount), 0) as amount
from source
union all
select
    'target' as side,
    count(*),
    count(distinct order_id),
    coalesce(sum(amount), 0)
from target
