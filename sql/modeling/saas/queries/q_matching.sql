-- Approved pairs share an account ID; unapproved candidates are queued with a reason.
-- step: pairs
SELECT a.app_id, a.customer_no, x.account_durable_id = y.account_durable_id AS same_account
FROM saas.approved_match AS a
INNER JOIN saas.key_map AS x ON x.source_system = 'app' AND x.source_key = a.app_id
INNER JOIN saas.key_map AS y ON y.source_system = 'billing' AND y.source_key = a.customer_no
ORDER BY a.app_id;
-- step: review
SELECT source_system, source_key, reason FROM saas.match_review ORDER BY 1, 2, 3;
-- step: distinct_ids
SELECT count(DISTINCT account_durable_id) FROM saas.key_map;
