-- step: create_slot
SELECT slot_name FROM pg_create_logical_replication_slot('orders_slot', 'test_decoding');
-- step: peek
SELECT data FROM pg_logical_slot_peek_changes('orders_slot', NULL, NULL, 'include-xids', '0');
-- step: get
SELECT data FROM pg_logical_slot_get_changes('orders_slot', NULL, NULL, 'include-xids', '0');
-- step: drop_slot
SELECT pg_drop_replication_slot('orders_slot');
-- step: slot_count
SELECT count(*) FROM pg_replication_slots WHERE slot_name = 'orders_slot';
