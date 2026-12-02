-- Writes by the ride application, and the extract's reads.
-- step: put
INSERT INTO p01_src.rides (ride_id, fare, updated_at, version)
VALUES (%(ride_id)s, %(fare)s, %(updated_at)s, %(version)s)
ON CONFLICT (ride_id) DO UPDATE
SET fare = excluded.fare, updated_at = excluded.updated_at, version = excluded.version;
-- step: delete
DELETE FROM p01_src.rides WHERE ride_id = %(ride_id)s;
-- step: repeatable_read
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
-- step: read_all
SELECT ride_id, fare, updated_at, version FROM p01_src.rides ORDER BY ride_id;
-- step: read_since
SELECT ride_id, fare, updated_at, version FROM p01_src.rides
WHERE updated_at > %(since)s
ORDER BY ride_id;
-- Also the first page of both paging methods.
-- step: page_time
SELECT ride_id, fare, updated_at, version FROM p01_src.rides
WHERE updated_at > %(since)s
ORDER BY updated_at, ride_id
LIMIT 2;
-- step: page_key
SELECT ride_id, fare, updated_at, version FROM p01_src.rides
WHERE (updated_at, ride_id) > (%(updated_at)s, %(ride_id)s)
ORDER BY updated_at, ride_id
LIMIT 2;
