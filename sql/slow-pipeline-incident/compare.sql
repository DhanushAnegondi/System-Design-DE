WITH expected AS (
  SELECT station_id, date_trunc('minute', ended_at) AS window_start, count(*) AS rides
  FROM ride_events
  WHERE ended_at >= $from_time AND ended_at < $to_time
  GROUP BY 1, 2
), got AS (
  SELECT station_id, window_start, rides
  FROM station_minute_counts_v2
  WHERE window_start >= $from_time AND window_start < $to_time
)
SELECT station_id, window_start, e.rides AS expected, g.rides AS got
FROM expected e FULL OUTER JOIN got g USING (station_id, window_start)
WHERE e.rides IS DISTINCT FROM g.rides
ORDER BY station_id, window_start;
