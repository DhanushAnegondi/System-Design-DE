INSERT INTO sink.orders (order_id, customer_id, amount, currency, status)
VALUES (%(order_id)s, %(customer_id)s, %(amount)s, %(currency)s, %(status)s)
ON CONFLICT (order_id) DO UPDATE SET
    customer_id = excluded.customer_id,
    amount = excluded.amount,
    currency = excluded.currency,
    status = excluded.status;
