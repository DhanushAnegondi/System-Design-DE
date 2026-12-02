SELECT m.plan, count(*) AS rides, sum(f.fare) AS revenue
FROM fct_ride AS f
JOIN dim_member AS m ON m.member_key = f.member_key
WHERE to_char(f.started_at, 'YYYY-MM') = '2026-06'
GROUP BY m.plan
ORDER BY m.plan
