-- Counted rows and money per day of placement, the partition of the target.
select
    cast(placed_at as date) as placed_day,
    count(*) as row_count,
    sum(amount) as amount
from target
where counted
group by placed_day
order by placed_day
