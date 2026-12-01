SELECT p.pipeline_id FROM pipelines p
WHERE p.active AND NOT EXISTS (SELECT 1 FROM expectations e
                               WHERE e.pipeline_id = p.pipeline_id
                                 AND e.due_at > $as_of + INTERVAL '12 hours')
ORDER BY p.pipeline_id;
