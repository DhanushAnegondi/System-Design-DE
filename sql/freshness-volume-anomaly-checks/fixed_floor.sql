-- weaker baseline 1: a fixed floor of 500 rows
SELECT data_day, arg_max(row_count, attempt) AS rides,
       arg_max(row_count, attempt) < 500 AS flagged
FROM load_runs
WHERE feed = $feed AND data_day BETWEEN $first_day AND $last_day
  AND status = 'success' AND finished_at <= $as_of
GROUP BY data_day
ORDER BY data_day;
