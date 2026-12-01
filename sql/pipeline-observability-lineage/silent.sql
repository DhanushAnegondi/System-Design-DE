-- silent runs: still marked running, no heartbeat for 10 minutes
SELECT job, data_day, attempt, date_diff('minute', heartbeat_at, $as_of) AS silent_minutes
FROM runs
WHERE status = 'running' AND heartbeat_at < $as_of - INTERVAL 10 MINUTE;
