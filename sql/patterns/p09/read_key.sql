SELECT idempotency_key, order_id, customer_id, points
FROM points_ledger
WHERE idempotency_key = %(key)s;
