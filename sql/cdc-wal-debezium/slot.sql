-- retained: WAL from the oldest position the slot may still need; behind: WAL past what was confirmed.
SELECT
    active,
    restart_lsn::text AS restart_lsn,
    confirmed_flush_lsn::text AS confirmed_flush_lsn,
    pg_current_wal_lsn()::text AS current_lsn,
    pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)::bigint AS retained_bytes,
    pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)::bigint AS behind_bytes
FROM pg_replication_slots
WHERE slot_name = %(slot)s;
