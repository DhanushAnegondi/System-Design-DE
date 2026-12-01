-- validity: rows where the rule is false or unknown
SELECT count(*) AS failing
FROM rides
WHERE day = $day AND revision = $revision
  AND (ride_id IS NOT NULL AND fare_cents >= 0 AND ended_at >= started_at
       AND status IN ('completed', 'cancelled')) IS NOT TRUE;
