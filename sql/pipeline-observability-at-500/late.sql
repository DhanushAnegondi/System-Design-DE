SELECT e.pipeline_id, e.period_start
FROM expectations e JOIN pipelines p ON p.pipeline_id = e.pipeline_id
WHERE p.active AND e.delivered_at IS NULL AND e.waived_at IS NULL AND e.due_at < $as_of
ORDER BY e.pipeline_id, e.period_start;
