-- Every statement scripts/capture_h4.py sends after setup.sql, one per step.

-- step: no_parallel
SET max_parallel_workers_per_gather = 0

-- step: no_jit
SET jit = off

-- step: analyze
ANALYZE stations, rides, payments

-- step: explain
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, SUMMARY OFF)

-- step: explain_json
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, SUMMARY OFF, FORMAT JSON)

-- step: setup_counts
SELECT (SELECT count(*) FROM stations) AS stations,
       count(*) AS rides,
       count(DISTINCT ride_day) AS days,
       (SELECT count(*) FROM payments) AS payments,
       sum(fare) AS fares,
       count(*) FILTER (WHERE station_id = 1) AS station_1,
       count(*) FILTER (WHERE station_id = 7) AS station_7,
       count(*) FILTER (WHERE city = 'c7') AS city_c7
FROM rides

-- step: k1_station_1
SELECT count(*), sum(fare) FROM rides WHERE station_id = 1

-- step: k1_station_7
SELECT count(*), sum(fare) FROM rides WHERE station_id = 7

-- step: k1_most_common
SELECT v, round(f::numeric, 4)::float8
FROM pg_stats,
     unnest(most_common_vals::text::text[], most_common_freqs) AS m (v, f)
WHERE tablename = 'rides' AND attname = 'station_id' AND v IN ('1', '7')
ORDER BY v

-- step: k2_join
SELECT r.ride_id, r.fare, p.amount
FROM rides r JOIN payments p ON p.ride_id = r.ride_id
WHERE r.station_id = 7
ORDER BY r.ride_id

-- step: no_hashjoin
SET enable_hashjoin = off

-- step: no_mergejoin
SET enable_mergejoin = off

-- step: reset_hashjoin
RESET enable_hashjoin

-- step: reset_mergejoin
RESET enable_mergejoin

-- step: k7_prepare
PREPARE by_station (int) AS SELECT count(*), sum(fare) FROM rides WHERE station_id = $1

-- step: k7_generic
SET plan_cache_mode = force_generic_plan

-- step: k7_custom
SET plan_cache_mode = force_custom_plan

-- step: k7_run_1
EXECUTE by_station (1)

-- step: k7_run_7
EXECUTE by_station (7)

-- step: k7_reset
RESET plan_cache_mode

-- step: k6_c7
SELECT ride_id, fare FROM rides WHERE station_id = 7 AND city = 'c7' ORDER BY ride_id

-- step: k6_c1
SELECT ride_id, fare FROM rides WHERE station_id = 7 AND city = 'c1' ORDER BY ride_id

-- step: k6_statistics
CREATE STATISTICS rides_station_city (dependencies) ON station_id, city FROM rides

-- step: k6_analyze
ANALYZE rides

-- step: load_rides
INSERT INTO rides
SELECT n + 1, s, 'c' || ((s - 1) % 10 + 1), date '2026-03-21', 2.00 + (n * 37 % 1000) / 100.0
FROM generate_series(20000, 24999) AS n,
     LATERAL (SELECT CASE WHEN n % 2 = 0 THEN 1 ELSE 2 + (n - 1) / 2 % 49 END AS s) AS pick

-- step: load_payments
INSERT INTO payments
SELECT ride_id, ride_id, ride_day, fare FROM rides WHERE ride_id > 20000

-- step: k3_new_day
SELECT r.ride_id, r.fare, p.amount
FROM rides r JOIN payments p ON p.ride_id = r.ride_id
WHERE r.ride_day = '2026-03-21' AND p.pay_day = '2026-03-21'
ORDER BY r.ride_id

-- step: k5_sort
SELECT ride_id, fare FROM rides ORDER BY fare, ride_id

-- step: k5_join
SELECT r.ride_id, r.fare, p.amount FROM rides r JOIN payments p ON p.ride_id = r.ride_id

-- step: k5_small
SET work_mem = '64kB'

-- step: k5_large
SET work_mem = '64MB'

-- step: k5_reset
RESET work_mem

-- step: no_nestloop
SET enable_nestloop = off

-- step: reset_nestloop
RESET enable_nestloop

-- step: k8_sum
SELECT sum(fare) FROM rides

-- step: k8_begin
BEGIN

-- step: k8_update
UPDATE rides SET fare = fare + 1

-- step: k8_rollback
ROLLBACK

-- step: k8_make_copy
CREATE TABLE rides_copy AS SELECT * FROM rides

-- step: k8_copy_sum
SELECT sum(fare) FROM rides_copy

-- step: k8_copy_update
UPDATE rides_copy SET fare = fare + 1
