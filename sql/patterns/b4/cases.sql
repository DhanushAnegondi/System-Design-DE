-- Setups and observations of the capture cases. Not part of the load.

-- step: add_row
INSERT INTO b4.raw_rides VALUES (9, '2026-03-08', %(ride_id)s, %(station_id)s, %(fare)s);

-- step: add_station
INSERT INTO b4.stations VALUES ('s2', 'Market East');

-- step: clear_day
DELETE FROM b4.raw_rides WHERE ride_day = DATE '2026-03-08';

-- step: reject_rows
INSERT INTO b4.raw_rides
SELECT n, DATE '2026-03-08', 'x' || n, 's1', CASE WHEN n <= %(bad)s THEN '-1.00' ELSE '1.00' END
FROM generate_series(1, 100) AS n;

-- step: naive_cast
SELECT sum(fare::numeric(8, 2)) FROM b4.raw_rides;

-- step: nan_at_least_zero
SELECT 'NaN'::numeric >= 0;

-- step: nan_naive_sum
SELECT station_id, count(*), sum(fare::numeric)
FROM b4.raw_rides
WHERE row_no IN (1, 9)
    AND CASE WHEN pg_input_is_valid(fare, 'numeric') THEN fare::numeric >= 0 END
GROUP BY station_id;

-- step: round
SELECT '4.005'::numeric(8, 2);

-- step: inner_join
SELECT count(*), sum(a.fare)
FROM accepted AS a
JOIN b4.stations AS s ON s.station_id = a.station_id;

-- step: null_sum
SELECT sum(fare::numeric), sum(fare::numeric) <> 17.00
FROM b4.raw_rides WHERE ride_day = DATE '2026-03-08';

-- step: forced_failure
DO $$ BEGIN RAISE EXCEPTION 'forced check failure'; END $$;

-- step: waiting
SELECT wait_event_type, wait_event FROM pg_stat_activity
WHERE application_name = 'writer-b' AND wait_event_type = 'Lock';

-- step: terminate
SELECT pg_terminate_backend(%(pid)s, 5000);

-- step: totals
SELECT station_key, station_name, rides, revenue FROM b4.totals
WHERE ride_day = DATE '2026-03-08' ORDER BY station_key;

-- step: rejects
SELECT row_no, ride_id, reason FROM b4.rejects
WHERE ride_day = DATE '2026-03-08' ORDER BY row_no;

-- step: held
SELECT ride_id, station_id, fare FROM b4.held
WHERE ride_day = DATE '2026-03-08' ORDER BY ride_id, fare;
