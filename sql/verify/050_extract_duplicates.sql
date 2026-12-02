-- Uniqueness check on the extract of a load, before it is merged.
select
    order_id,
    count(*) as copies
from extract
group by order_id
having count(*) > 1
order by order_id
