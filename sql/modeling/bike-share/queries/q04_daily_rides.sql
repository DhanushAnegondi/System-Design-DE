-- question: How many rides start per day on weekdays and on weekends?
-- reader: Rebalancing team lead, deciding shift sizes.
SELECT
    d.is_weekend,
    count(DISTINCT d.date_key) AS day_count,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / count(DISTINCT d.date_key), 1) AS rides_per_day
FROM bikeshare.dim_date AS d
LEFT JOIN bikeshare.fct_ride AS r ON d.date_key = r.start_date_key
GROUP BY d.is_weekend
ORDER BY d.is_weekend;
