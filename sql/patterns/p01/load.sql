-- The target side of the loads and of the reconcile.
-- step: lock_watermark
SELECT updated_at FROM p01_tgt.watermark WHERE job = 'rides' FOR UPDATE;
-- The watermark only moves forward; greatest() ignores a NULL.
-- step: advance
UPDATE p01_tgt.watermark SET updated_at = greatest(updated_at, %(updated_at)s::timestamptz)
WHERE job = 'rides';
-- step: read_watermark
SELECT updated_at FROM p01_tgt.watermark WHERE job = 'rides';
-- step: stored
SELECT fare, updated_at, version, is_deleted FROM p01_tgt.rides_inc WHERE ride_id = %(ride_id)s;
-- Higher version wins; a ride marked deleted accepts nothing.
-- step: upsert
INSERT INTO p01_tgt.rides_inc AS t (ride_id, fare, updated_at, version)
VALUES (%(ride_id)s, %(fare)s, %(updated_at)s, %(version)s)
ON CONFLICT (ride_id) DO UPDATE
SET fare = excluded.fare, updated_at = excluded.updated_at, version = excluded.version
WHERE t.version < excluded.version AND NOT t.is_deleted
RETURNING ride_id;
-- step: conflict
INSERT INTO p01_tgt.load_conflicts (ride_id, version, fare, updated_at, found_by)
VALUES (%(ride_id)s, %(version)s, %(fare)s, %(updated_at)s, %(found_by)s);
-- step: live_ids
SELECT ride_id FROM p01_tgt.rides_inc WHERE NOT is_deleted ORDER BY ride_id;
-- step: mark_deleted
UPDATE p01_tgt.rides_inc SET is_deleted = true WHERE ride_id = %(ride_id)s;
-- step: full_delete
DELETE FROM p01_tgt.rides_full;
-- step: full_truncate
TRUNCATE p01_tgt.rides_full;
-- step: full_insert
INSERT INTO p01_tgt.rides_full (ride_id, fare, updated_at, version)
VALUES (%(ride_id)s, %(fare)s, %(updated_at)s, %(version)s);
-- step: read_full
SELECT ride_id, fare, updated_at, version FROM p01_tgt.rides_full ORDER BY ride_id;
-- step: count_full
SELECT count(*) FROM p01_tgt.rides_full;
-- step: read_inc
SELECT ride_id, fare, updated_at, version, is_deleted FROM p01_tgt.rides_inc ORDER BY ride_id;
-- step: read_conflicts
SELECT ride_id, version, fare, found_by FROM p01_tgt.load_conflicts ORDER BY conflict_id;
-- step: waiting
SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = %(pid)s;
