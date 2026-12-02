INSERT INTO points_ledger (idempotency_key, order_id, customer_id, points)
VALUES (%(key)s, %(order_id)s, %(customer_id)s, %(points)s)
ON CONFLICT (idempotency_key) DO NOTHING
RETURNING idempotency_key, points;
