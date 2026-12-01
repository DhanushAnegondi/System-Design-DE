SELECT DISTINCT d.upstream_id, d.downstream_id
FROM dependencies d
JOIN expectations l ON l.pipeline_id = d.downstream_id
JOIN expectations u ON u.pipeline_id = d.upstream_id
WHERE u.period_start < l.period_end AND u.period_end > l.period_start AND l.due_at < u.due_at
ORDER BY d.upstream_id, d.downstream_id;
