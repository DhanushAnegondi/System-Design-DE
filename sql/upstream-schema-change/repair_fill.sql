INSERT INTO rides (ride_id, version, fare_cents, status)
VALUES ('r902', 1, 420, 'completed')
ON CONFLICT (ride_id) DO UPDATE
SET fare_cents = excluded.fare_cents
WHERE excluded.version = rides.version AND excluded.status = rides.status
  AND rides.fare_cents IS NULL AND excluded.fare_cents IS NOT NULL
