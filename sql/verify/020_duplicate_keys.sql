-- Orders held more than once. The grain of the target is one row per order.
select
    order_id,
    count(*) as copies
from target
group by order_id
having count(*) > 1
order by order_id
