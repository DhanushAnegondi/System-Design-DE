-- step: seed
INSERT INTO shop.orders VALUES
    (4821, 'new', 30, 1, '2026-07-01 09:00:00'),
    (4822, 'new', 18, 1, '2026-07-01 09:00:00'),
    (4823, 'new', 45, 1, '2026-07-01 09:00:00');
-- step: pay
UPDATE shop.orders SET status = 'paid', source_version = 2, changed_at = '2026-07-01 09:05:00'
WHERE order_id = 4821;
-- step: refund
UPDATE shop.orders SET status = 'refunded', source_version = 3, changed_at = '2026-07-01 09:10:00'
WHERE order_id = 4821;
-- step: remove
DELETE FROM shop.orders WHERE order_id = 4822;
-- step: insert_held
INSERT INTO shop.orders VALUES (4824, 'new', 12, 1, '2026-07-01 10:00:00');
-- step: insert_fast
INSERT INTO shop.orders VALUES (4825, 'new', 7, 1, '2026-07-01 10:00:05');
