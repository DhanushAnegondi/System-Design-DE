CREATE INDEX expectations_undelivered ON expectations (due_at) WHERE delivered_at IS NULL;
