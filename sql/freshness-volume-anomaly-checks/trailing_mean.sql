-- weaker baseline 2: the average of the previous 7 days' successful loads
WITH latest AS (
  SELECT data_day, arg_max(row_count, attempt) AS rides
  FROM load_runs
  WHERE feed = $feed AND status = 'success' AND finished_at <= $as_of
  GROUP BY data_day
)
SELECT round(avg(p.rides), 2) AS mean, round(0.8 * avg(p.rides), 2) AS limit_rides,
       count(*) AS days, t.rides, t.rides < 0.8 * avg(p.rides) AS flagged
FROM latest p
JOIN latest t ON t.data_day = $data_day::DATE
WHERE p.data_day BETWEEN $data_day::DATE - 7 AND $data_day::DATE - 1
GROUP BY t.rides;
