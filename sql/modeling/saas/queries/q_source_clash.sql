-- The same raw ID in both systems is two accounts.
-- step: source_clash
SELECT source_system, source_key, account_durable_id FROM saas.key_map
WHERE source_key = '1001' ORDER BY source_system;
