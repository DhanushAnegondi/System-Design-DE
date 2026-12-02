-- One transaction: lock, copy, validate.sql, clean.sql, join.sql, aggregate.sql, checks.sql, write.

-- step: lock
SELECT pg_advisory_xact_lock(hashtext('daily_station_revenue'), 20260308);

-- step: copy
CREATE TEMP TABLE day_rows ON COMMIT DROP AS
SELECT * FROM b4.raw_rides WHERE ride_day = DATE '2026-03-08';

-- step: write
DELETE FROM b4.totals WHERE ride_day = DATE '2026-03-08';
INSERT INTO b4.totals
SELECT ride_day, station_key, station_name, rides, revenue FROM day_totals;
DELETE FROM b4.rejects WHERE ride_day = DATE '2026-03-08';
INSERT INTO b4.rejects
SELECT ride_day, row_no, ride_id, station_id, fare, reason FROM checked WHERE reason IS NOT NULL;
DELETE FROM b4.held WHERE ride_day = DATE '2026-03-08';
INSERT INTO b4.held
SELECT ride_day, ride_id, station_id, fare FROM held_rows;
