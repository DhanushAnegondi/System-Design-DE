-- Rows, distinct orders and money that count in the target.
select
    count(*) as row_count,
    count(distinct order_id) as order_count,
    coalesce(sum(amount), 0) as amount
from target
where counted
