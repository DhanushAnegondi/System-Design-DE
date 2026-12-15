-- B9 log-based CDC: the statements scripts/capture_b9.py runs on PostgreSQL, by step name.

-- step: setup
CREATE TABLE orders (
    order_id    text PRIMARY KEY,
    customer_id text NOT NULL,
    amount      numeric(10, 2) NOT NULL,
    currency    text NOT NULL,
    status      text NOT NULL,
    invoice     text
);
CREATE TABLE clicks (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, payload text NOT NULL);
-- Publishes insert, update, delete and truncate: the default.
CREATE PUBLICATION orders_pub FOR TABLE orders;

-- step: insert
INSERT INTO orders (order_id, customer_id, amount, currency, status)
VALUES (%(order_id)s, %(customer_id)s, %(amount)s, %(currency)s, %(status)s);

-- step: attach_invoice
-- 300 base64 SHA-256 digests: 13,200 characters that do not compress, so the value is stored out of line.
UPDATE orders
SET invoice = (
    SELECT string_agg(encode(sha256(convert_to('invoice-' || order_id || '-' || g, 'UTF8')), 'base64'), '' ORDER BY g)
    FROM generate_series(1, 300) AS g
)
WHERE order_id = %(order_id)s;

-- step: new_invoice
-- A different invoice of the same size: the update sends it in full.
UPDATE orders
SET invoice = (
    SELECT string_agg(encode(sha256(convert_to('invoice-v2-' || order_id || '-' || g, 'UTF8')), 'base64'), '' ORDER BY g)
    FROM generate_series(1, 300) AS g
)
WHERE order_id = %(order_id)s;

-- step: set_status
UPDATE orders SET status = %(status)s WHERE order_id = %(order_id)s;

-- step: delete
DELETE FROM orders WHERE order_id = %(order_id)s;

-- step: replica_identity_full
ALTER TABLE orders REPLICA IDENTITY FULL;

-- step: replica_identity_default
ALTER TABLE orders REPLICA IDENTITY DEFAULT;

-- step: change_key
UPDATE orders SET order_id = %(new_id)s WHERE order_id = %(order_id)s;

-- step: foreign_message
-- Another application's message, not transactional: decoded on its own, outside any Begin and Commit.
SELECT pg_logical_emit_message(false, 'audit', 'nightly export started')::text AS lsn;

-- step: truncate
BEGIN;
TRUNCATE orders;
INSERT INTO orders (order_id, customer_id, amount, currency, status)
VALUES (%(order_id)s, %(customer_id)s, %(amount)s, %(currency)s, %(status)s);
COMMIT;

-- step: transaction
BEGIN;
INSERT INTO orders (order_id, customer_id, amount, currency, status)
VALUES (%(order_id)s, %(customer_id)s, %(amount)s, %(currency)s, %(status)s);
UPDATE orders SET status = %(refund)s WHERE order_id = %(refunded)s;
COMMIT;

-- step: add_column
ALTER TABLE orders ADD COLUMN channel text DEFAULT 'web';

-- step: set_status_channel
UPDATE orders SET status = %(status)s, channel = %(channel)s WHERE order_id = %(order_id)s;

-- step: clicks
-- Busy traffic on a table the publication does not hold.
INSERT INTO clicks (payload) SELECT repeat(md5(g::text), 8) FROM generate_series(1, %(rows)s) AS g;

-- step: keep_size
ALTER SYSTEM SET max_slot_wal_keep_size = '64MB';

-- step: reload
SELECT pg_reload_conf();

-- step: checkpoint
CHECKPOINT;

-- step: drop_slot
SELECT pg_drop_replication_slot('orders_slot');

-- step: create_slot
-- A replication command, sent on a replication connection: the slot, and a snapshot of the rows before it.
CREATE_REPLICATION_SLOT orders_slot LOGICAL pgoutput (SNAPSHOT 'export')

-- step: snapshot_read
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET TRANSACTION SNAPSHOT %(snapshot)s;
SELECT * FROM orders ORDER BY order_id;
COMMIT;

-- step: count_now
SELECT count(*) AS orders FROM orders;

-- step: peek
SELECT lsn::text AS lsn, xid::text AS xid, data
FROM pg_logical_slot_peek_binary_changes(
  'orders_slot', NULL, 10000,
  'proto_version', '1',
  'publication_names', 'orders_pub',
  'messages', 'true'
);

-- step: advance
SELECT end_lsn::text AS end_lsn FROM pg_replication_slot_advance('orders_slot', %(upto)s::pg_lsn);

-- step: heartbeat
SELECT pg_logical_emit_message(true, 'heartbeat', 'beat')::text AS lsn;

-- step: log_running
-- The record of running transactions that the background writer and checkpoints also write.
SELECT pg_log_standby_snapshot()::text AS lsn;

-- step: open_insert
-- On a second connection, left open: a transaction that has written and not committed.
INSERT INTO clicks (payload) VALUES ('left open');

-- step: open_sessions
SELECT state, backend_xid IS NOT NULL AS has_xid FROM pg_stat_activity WHERE state = 'idle in transaction';

-- step: source_rows
SELECT order_id, status, amount::text AS amount, length(invoice) AS invoice_chars, pg_column_size(invoice) AS invoice_bytes,
       left(encode(sha256(convert_to(invoice, 'UTF8')), 'hex'), 12) AS invoice_sha
FROM orders
ORDER BY order_id;

-- step: publication
SELECT pubname, schemaname || '.' || tablename AS table_name FROM pg_publication_tables ORDER BY 1, 2;

-- step: slot
SELECT slot_name, plugin, slot_type, active,
       restart_lsn::text AS restart_lsn,
       confirmed_flush_lsn::text AS confirmed_flush_lsn,
       pg_current_wal_lsn()::text AS current_lsn,
       pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)::bigint AS retained_bytes,
       pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)::bigint AS behind_bytes,
       wal_status, safe_wal_size, invalidation_reason
FROM pg_replication_slots
WHERE slot_name = 'orders_slot';

-- step: settings
SELECT current_setting('wal_level') AS wal_level,
       current_setting('max_wal_size') AS max_wal_size,
       current_setting('wal_segment_size') AS wal_segment_size,
       current_setting('max_slot_wal_keep_size') AS max_slot_wal_keep_size;

-- step: no_key_table
CREATE TABLE order_notes (order_id text NOT NULL, note text NOT NULL);
ALTER PUBLICATION orders_pub ADD TABLE order_notes;
INSERT INTO order_notes (order_id, note) VALUES ('ord_4821', 'gift wrap');

-- step: no_key_update
UPDATE order_notes SET note = 'no gift wrap' WHERE order_id = 'ord_4821';
