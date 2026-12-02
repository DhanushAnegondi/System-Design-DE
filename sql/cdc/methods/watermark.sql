-- step: extract
SELECT order_id, status, amount, source_version, changed_at::text
FROM shop.orders
WHERE changed_at > %(since)s::timestamp
ORDER BY order_id;
-- step: extract_overlap
SELECT order_id, status, amount, source_version, changed_at::text
FROM shop.orders
WHERE changed_at >= %(since)s::timestamp - interval '5 seconds'
ORDER BY order_id;
-- step: upsert
INSERT INTO shop.orders_copy VALUES (%s, %s, %s, %s, %s)
ON CONFLICT (order_id) DO UPDATE
SET status = EXCLUDED.status,
    amount = EXCLUDED.amount,
    source_version = EXCLUDED.source_version,
    changed_at = EXCLUDED.changed_at;
-- step: source
SELECT order_id, status, amount, source_version FROM shop.orders ORDER BY order_id;
-- step: target
SELECT order_id, status, amount, source_version FROM shop.orders_copy ORDER BY order_id;
-- step: keys_only_in_target
SELECT order_id FROM shop.orders_copy
EXCEPT
SELECT order_id FROM shop.orders;
