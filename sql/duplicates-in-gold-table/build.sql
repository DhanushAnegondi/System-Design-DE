-- The build before the fix: a plain join, one output row per matching station row.
INSERT INTO gold_rides
SELECT s.ride_id, s.ride_date, s.station_id, d.station_name, s.fare_cents, s.version
FROM silver_rides s
JOIN stations d ON d.station_id = s.station_id;
