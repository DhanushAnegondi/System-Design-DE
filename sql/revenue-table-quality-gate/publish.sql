BEGIN;
INSERT INTO publications (day, revision) VALUES ($day, 0) ON CONFLICT (day) DO NOTHING;
UPDATE publications
SET revision = $revision, attempt_id = $attempt, publish_id = $publish_id
WHERE day = $day AND revision < $revision
  AND (SELECT count(*) FROM gate_results g
       WHERE g.attempt_id = $attempt AND g.day = $day AND g.revision = $revision AND g.failing = 0) = 6
  AND (revision = 0 OR EXISTS (SELECT 1 FROM approvals a
       WHERE a.attempt_id = $attempt AND a.replaces_revision = publications.revision));
DELETE FROM revenue_daily
WHERE day = $day AND EXISTS (SELECT 1 FROM publications p WHERE p.day = $day AND p.publish_id = $publish_id);
INSERT INTO revenue_daily (day, currency, line_count, total_minor)
SELECT c.day, c.currency, c.line_count, c.total_minor
FROM control_totals c
WHERE c.day = $day
  AND EXISTS (SELECT 1 FROM publications p WHERE p.day = $day AND p.publish_id = $publish_id AND p.revision = c.revision);
INSERT INTO outbox (publish_id, day, revision, attempt_id)
SELECT publish_id, day, revision, attempt_id FROM publications WHERE day = $day AND publish_id = $publish_id;
COMMIT;
