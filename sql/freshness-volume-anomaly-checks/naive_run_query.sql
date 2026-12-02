-- the run table alone: a day that never ran has no row to report
SELECT data_day, max(finished_at) AS last_finished_at, count(*) AS runs
FROM load_runs
WHERE feed = $feed AND data_day BETWEEN $first_day AND $last_day AND finished_at <= $as_of
GROUP BY data_day
ORDER BY data_day;
