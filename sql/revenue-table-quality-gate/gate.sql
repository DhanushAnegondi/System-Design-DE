INSERT INTO gate_results (attempt_id, day, revision, check_name, failing)
WITH s AS (SELECT * FROM staged_lines WHERE attempt_id = $attempt),
m AS (SELECT * FROM manifest_lines WHERE day = $day AND revision = $revision),
c AS (SELECT * FROM control_totals WHERE day = $day AND revision = $revision),
t AS (SELECT currency, count(*) AS line_count, sum(amount_minor) AS total_minor FROM s GROUP BY currency),
results AS (
  SELECT 'missing_lines' AS check_name,
         count(*) AS failing FROM m WHERE NOT EXISTS (SELECT 1 FROM s WHERE s.line_id = m.line_id)
  UNION ALL
  SELECT 'extra_lines', count(*) FROM s WHERE NOT EXISTS (SELECT 1 FROM m WHERE m.line_id = s.line_id)
  UNION ALL
  SELECT 'repeated_lines', count(*) FROM (SELECT line_id FROM s GROUP BY line_id HAVING count(*) > 1) d
  UNION ALL
  SELECT 'changed_lines', count(*) FROM s JOIN m USING (line_id)
  WHERE s.amount_minor IS DISTINCT FROM m.amount_minor OR s.currency IS DISTINCT FROM m.currency
  UNION ALL
  SELECT 'sign_rule', count(*) FROM s
  WHERE ((kind = 'charge' AND amount_minor > 0) OR (kind = 'refund' AND amount_minor < 0)) IS NOT TRUE
  UNION ALL
  SELECT 'control_totals',
         count(*) + CASE WHEN (SELECT count(*) FROM c) = 0 THEN 1 ELSE 0 END
  FROM c FULL OUTER JOIN t ON t.currency = c.currency
  WHERE c.currency IS NULL
     OR c.line_count IS DISTINCT FROM coalesce(t.line_count, 0)
     OR c.total_minor IS DISTINCT FROM coalesce(t.total_minor, 0)
)
SELECT $attempt, $day, $revision, check_name, failing FROM results
ON CONFLICT (attempt_id, check_name) DO NOTHING;
