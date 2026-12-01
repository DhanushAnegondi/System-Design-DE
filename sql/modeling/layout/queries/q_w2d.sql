SELECT m.plan, count(*) AS rides, sum(f.fare) AS revenue
FROM fct_ride AS f
JOIN dim_member AS m ON m.member_key = f.member_key
JOIN dim_date AS d ON d.date_key = f.date_key
WHERE d.month = '2026-06'
GROUP BY m.plan
ORDER BY m.plan
