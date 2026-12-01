INSERT INTO points_no_key (order_id, customer_id, points)
VALUES (%(order_id)s, %(customer_id)s, %(points)s)
RETURNING entry_id, order_id, points;
