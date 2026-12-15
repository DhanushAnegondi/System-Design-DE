WITH late AS (
  SELECT e.pipeline_id, e.period_start, e.period_end
  FROM expectations e JOIN pipelines p ON p.pipeline_id = e.pipeline_id
  WHERE p.active AND e.delivered_at IS NULL AND e.waived_at IS NULL AND e.due_at < $as_of
)
SELECT l.pipeline_id, p.team, p.page_tier, min(l.period_start) AS since, count(*) AS late_periods
FROM late l JOIN pipelines p ON p.pipeline_id = l.pipeline_id
WHERE NOT EXISTS (
  SELECT 1 FROM dependencies d
  JOIN expectations u ON u.pipeline_id = d.upstream_id
  JOIN pipelines q ON q.pipeline_id = u.pipeline_id
  WHERE d.downstream_id = l.pipeline_id AND q.active AND u.due_at < $as_of
    AND u.period_start < l.period_end AND u.period_end > l.period_start
    AND ((u.delivered_at IS NULL AND u.waived_at IS NULL)
         OR (u.delivered_at > u.due_at AND u.delivered_at > $as_of - INTERVAL '30 minutes')))
GROUP BY l.pipeline_id, p.team, p.page_tier
ORDER BY p.page_tier, l.pipeline_id;
