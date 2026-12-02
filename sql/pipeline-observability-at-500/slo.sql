SELECT p.pipeline_id, p.tier, count(*) AS periods,
       count(*) FILTER (WHERE e.delivered_at <= e.due_at) AS on_time
FROM expectations e JOIN pipelines p ON p.pipeline_id = e.pipeline_id
WHERE p.active AND e.due_at > $as_of - INTERVAL '30 days' AND e.due_at <= $as_of
GROUP BY p.pipeline_id, p.tier
ORDER BY p.pipeline_id;
