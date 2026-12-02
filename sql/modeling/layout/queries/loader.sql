-- The loader of claim 13. One transaction per message, search_path = monthly.

-- step: upsert_key
INSERT INTO ride_key (ride_id, version, is_deleted)
VALUES (%(ride_id)s, %(version)s, %(is_deleted)s)
ON CONFLICT (ride_id) DO UPDATE
SET version = EXCLUDED.version, is_deleted = EXCLUDED.is_deleted
WHERE ride_key.version < EXCLUDED.version
RETURNING version

-- step: delete_old
DELETE FROM fct_ride WHERE ride_id = %(ride_id)s

-- step: insert_ride
INSERT INTO fct_ride (ride_id, version, member_key, station_key, date_key, started_at, fare)
VALUES (
    %(ride_id)s, %(version)s, %(member_key)s, %(station_key)s,
    %(started_at)s::timestamp::date, %(started_at)s, %(fare)s
)

-- step: read_key
SELECT version, is_deleted FROM ride_key WHERE ride_id = %(ride_id)s

-- step: read_ride
SELECT member_key, station_key, started_at, fare FROM fct_ride WHERE ride_id = %(ride_id)s

-- step: rows_for_id
SELECT ride_id, version, started_at, fare FROM fct_ride
WHERE ride_id = %(ride_id)s
ORDER BY started_at
