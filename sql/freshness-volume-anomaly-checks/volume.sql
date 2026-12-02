-- volume: the newest successful attempt against the same weekday of the 8 weeks before
WITH latest AS (
  SELECT data_day, arg_max(row_count, attempt) AS rides
  FROM load_runs
  WHERE feed = $feed AND status = 'success' AND finished_at <= $as_of
  GROUP BY data_day
),
history AS (
  SELECT median(rides) AS usual, count(*) AS days
  FROM latest
  WHERE data_day IN (SELECT $data_day::DATE - 7 * w::INTEGER FROM range(1, 9) t(w))
)
SELECT t.rides, h.usual, h.days,
       CASE WHEN t.rides IS NULL THEN NULL
            WHEN h.days < 4 THEN 'no_baseline'
            WHEN t.rides < 0.8 * h.usual THEN 'short'
            WHEN t.rides > 1.2 * h.usual THEN 'high'
            ELSE 'ok' END AS volume
FROM history h
LEFT JOIN latest t ON t.data_day = $data_day;
