INSERT INTO expectations (pipeline_id, period_start, period_end, due_at)
SELECT p.pipeline_id, s.period_start, s.period_start + p.period, s.period_start + p.period + p.due_after
FROM pipelines p,
     LATERAL generate_series(CAST(date_trunc('day', $from_day) AS TIMESTAMP),
                             $as_of + INTERVAL '48 hours', p.period) AS s(period_start)
WHERE p.active
ON CONFLICT (pipeline_id, period_start, period_end) DO NOTHING;
