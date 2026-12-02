INSERT INTO alerts (pipeline_id, page_tier, since, opened_at)
SELECT pipeline_id, page_tier, since, $as_of FROM roots_now
ON CONFLICT (pipeline_id) DO UPDATE SET
  page_tier = excluded.page_tier,
  since = excluded.since,
  opened_at = CASE WHEN alerts.closed_at IS NULL THEN alerts.opened_at ELSE excluded.opened_at END,
  notified_at = CASE WHEN alerts.closed_at IS NULL AND excluded.page_tier >= alerts.page_tier
                     THEN alerts.notified_at END,
  closed_at = NULL,
  close_reason = NULL;
