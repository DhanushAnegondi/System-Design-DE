-- close it once the highest attempt has succeeded
UPDATE alerts
SET closed_at = $as_of
WHERE kind = 'failed' AND closed_at IS NULL
  AND (SELECT arg_max(r.status, r.attempt) FROM runs r
       WHERE r.job = alerts.job AND r.data_day = alerts.data_day) = 'success';
