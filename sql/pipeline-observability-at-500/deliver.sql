UPDATE expectations SET delivered_at = $finished_at
WHERE pipeline_id = $pipeline_id AND period_start = $period_start AND delivered_at IS NULL;
