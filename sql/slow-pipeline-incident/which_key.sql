SELECT station_id, count(*) AS rides,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1) AS percent
FROM ride_events
WHERE ended_at >= $from_time AND ended_at < $to_time
GROUP BY station_id
ORDER BY rides DESC, station_id
LIMIT 3;
