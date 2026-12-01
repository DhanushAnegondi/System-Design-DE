-- newest event: minutes from the newest ride to the end of the data day; empty when unknown
SELECT date_diff('minute', arg_max_null(newest_event_at, attempt),
                 ($data_day::DATE + 1)::TIMESTAMP) AS minutes_behind
FROM load_runs
WHERE feed = $feed AND data_day = $data_day
  AND status = 'success' AND finished_at <= $as_of;
