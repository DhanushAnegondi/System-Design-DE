-- question: It reads each member's plan today, so rides taken before a plan change move to the new plan.
-- reader: Pricing manager, deciding plan fees.
SELECT
    c.plan,
    count(*) AS rides,
    sum(r.fare_amount) AS revenue_eur,
    round(avg(r.duration_min), 1) AS avg_minutes
FROM bikeshare.fct_ride AS r
INNER JOIN bikeshare.dim_member AS m ON r.member_key = m.member_key
INNER JOIN bikeshare.dim_member AS c ON m.member_id = c.member_id AND c.is_current
GROUP BY c.plan
ORDER BY c.plan;
