SELECT station_key, count(*) AS rides
FROM fct_ride
WHERE started_at >= '2026-06-15' AND started_at < '2026-06-16'
GROUP BY station_key
ORDER BY station_key
