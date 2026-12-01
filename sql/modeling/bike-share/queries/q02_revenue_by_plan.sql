-- question: What do rides earn by the plan the member had when riding?
-- reader: Pricing manager, deciding plan fees.
SELECT
    m.plan,
    count(*) AS rides,
    sum(r.fare_amount) AS revenue_eur,
    round(avg(r.duration_min), 1) AS avg_minutes
FROM bikeshare.fct_ride AS r
INNER JOIN bikeshare.dim_member AS m ON r.member_key = m.member_key
GROUP BY m.plan
ORDER BY m.plan;
