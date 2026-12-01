-- arrival: starts from the expectation, so a run that never happened still gives a row
SELECT e.data_day,
       CASE WHEN min(r.finished_at) IS NULL AND $as_of <= e.due_at THEN 'waiting'
            WHEN min(r.finished_at) IS NULL THEN 'missing'
            WHEN min(r.finished_at) <= e.due_at THEN 'on_time'
            ELSE 'late' END AS arrival
FROM expected_loads e
LEFT JOIN load_runs r
  ON r.feed = e.feed AND r.data_day = e.data_day
 AND r.status = 'success' AND r.finished_at <= $as_of
WHERE e.feed = $feed AND e.data_day = $data_day
GROUP BY e.data_day, e.due_at;
