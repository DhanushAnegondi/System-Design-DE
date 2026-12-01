SELECT idempotency_key, order_id, customer_id, points
FROM points_ledger
ORDER BY idempotency_key;
