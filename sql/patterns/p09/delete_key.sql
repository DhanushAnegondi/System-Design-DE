DELETE FROM points_ledger
WHERE idempotency_key = %(key)s;
