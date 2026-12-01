SELECT m.plan, count(*) AS rides, sum(f.fare) AS revenue
FROM fct_ride AS f
JOIN dim_member AS m ON m.member_key = f.member_key
WHERE f.started_at >= '2026-06-01' AND f.started_at < '2026-07-01'
GROUP BY m.plan
ORDER BY m.plan
