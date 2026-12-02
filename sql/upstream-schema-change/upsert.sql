INSERT INTO rides (ride_id, version, fare_cents, status)
VALUES ('r902', 1, 420, 'completed')
ON CONFLICT (ride_id) DO UPDATE
SET version = excluded.version, fare_cents = excluded.fare_cents, status = excluded.status
WHERE excluded.version > rides.version
