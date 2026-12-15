-- P32 HyperLogLog: the statements scripts/capture_p32.py runs on DuckDB, in order. The page prints each step
-- as written here, less comments (site/tests/component/hyperloglog-distinct-counts.test.tsx).

-- step: schema
create table events (country varchar, day date, rider_id varchar);
create table daily_sketch (country varchar, day date, register usmallint, rank utinyint);

-- step: engine_daily
select country, day,
       count(distinct rider_id) as exact,
       approx_count_distinct(rider_id) as engine
from events
group by country, day
order by country, day;

-- step: summed_days
select country, sum(exact) as summed_days
from (
  select country, day, count(distinct rider_id) as exact
  from events
  group by country, day
)
group by country
order by country;

-- step: engine_week
select country,
       count(distinct rider_id) as exact,
       approx_count_distinct(rider_id) as engine
from events
group by country
order by country;

-- step: merge_week
with merged as (
  select country, register, max(rank) as rank
  from daily_sketch
  group by country, register
),
summed as (
  select country,
         16384 - count(*) as empty,
         16384 - count(*) + sum(pow(0.5, rank)) as harmonic
  from merged
  group by country
),
raw as (
  select country, empty,
         0.7213 / (1 + 1.079 / 16384) * 16384 * 16384 / harmonic as raw
  from summed
)
select country, empty, raw,
       case when raw <= 2.5 * 16384 and empty > 0
            then 16384 * ln(16384 / empty)
            else raw end as estimate
from raw
order by country;
