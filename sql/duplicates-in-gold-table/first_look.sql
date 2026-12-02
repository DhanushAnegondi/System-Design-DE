SELECT 'silver_rides' AS step, ride_id AS dup_key, count(*) AS copies FROM silver_rides GROUP BY ride_id HAVING count(*) > 1
UNION ALL
SELECT 'stations', station_id, count(*) FROM stations GROUP BY station_id HAVING count(*) > 1
UNION ALL
SELECT 'gold_rides', ride_id, count(*) FROM gold_rides GROUP BY ride_id HAVING count(*) > 1
