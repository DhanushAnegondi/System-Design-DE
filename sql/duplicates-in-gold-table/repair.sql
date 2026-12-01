CREATE OR REPLACE TEMPORARY TABLE bad_keys AS
SELECT ride_id FROM gold_rides GROUP BY ride_id HAVING count(*) > 1;

CREATE OR REPLACE TEMPORARY TABLE rebuilt AS
SELECT s.ride_id, s.ride_date, s.station_id, d.station_name, s.fare_cents, s.version
FROM silver_rides s
JOIN (SELECT station_id, station_name,
             row_number() OVER (PARTITION BY station_id ORDER BY updated_at DESC) AS rn
      FROM stations) d ON d.station_id = s.station_id AND d.rn = 1
WHERE s.ride_id IN (SELECT ride_id FROM bad_keys);

-- stop unless all three numbers are equal
SELECT (SELECT count(*) FROM bad_keys), (SELECT count(*) FROM rebuilt), (SELECT count(DISTINCT ride_id) FROM rebuilt);

-- note this number; the delete below must report the same
SELECT count(*) FROM gold_rides WHERE ride_id IN (SELECT ride_id FROM bad_keys);

BEGIN;
DELETE FROM gold_rides WHERE ride_id IN (SELECT ride_id FROM bad_keys);
INSERT INTO gold_rides (ride_id, ride_date, station_id, station_name, fare_cents, version)
SELECT ride_id, ride_date, station_id, station_name, fare_cents, version FROM rebuilt;
COMMIT;
