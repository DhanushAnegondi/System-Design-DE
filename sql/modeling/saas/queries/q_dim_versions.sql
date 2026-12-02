-- Every account version, for checking the row key each month used.
-- step: dim_versions
SELECT d.account_key, k.source_key, d.valid_from::text, d.valid_to::text, d.country
FROM saas.dim_account AS d
INNER JOIN saas.key_map AS k
    ON d.account_durable_id = k.account_durable_id AND k.source_system = 'app'
ORDER BY k.source_key, d.valid_from;
