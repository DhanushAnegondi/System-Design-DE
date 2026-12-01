-- open (or reopen) one alert for each job and day whose highest attempt failed
INSERT INTO alerts (job, data_day, kind, opened_at)
SELECT r.job, r.data_day, 'failed', $as_of
FROM runs r
WHERE r.status = 'failed'
  AND r.attempt = (SELECT max(n.attempt) FROM runs n
                   WHERE n.job = r.job AND n.data_day = r.data_day)
ON CONFLICT (job, data_day, kind) DO UPDATE
SET opened_at = excluded.opened_at, closed_at = NULL, notified_at = NULL
WHERE alerts.closed_at IS NOT NULL;
