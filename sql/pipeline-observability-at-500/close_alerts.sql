UPDATE alerts SET closed_at = $as_of,
  close_reason = CASE
    WHEN NOT (SELECT p.active FROM pipelines p WHERE p.pipeline_id = alerts.pipeline_id) THEN 'retired'
    WHEN EXISTS (SELECT 1 FROM expectations e WHERE e.pipeline_id = alerts.pipeline_id
                   AND e.delivered_at IS NULL AND e.waived_at IS NULL
                   AND e.due_at < $as_of) THEN 'merged'
    ELSE 'recovered' END
WHERE closed_at IS NULL AND pipeline_id NOT IN (SELECT pipeline_id FROM roots_now);
