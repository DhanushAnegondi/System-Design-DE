-- H4 bike-share tables (scripts/capture_h4.py). Fixed data: no random numbers.
-- autovacuum is off so nothing refreshes statistics behind the run.
DROP TABLE IF EXISTS stations, rides, payments, rides_copy;

CREATE TABLE stations (station_id int, city text) WITH (autovacuum_enabled = false);
CREATE TABLE rides (ride_id int, station_id int, city text, ride_day date, fare numeric(8, 2))
    WITH (autovacuum_enabled = false);
CREATE TABLE payments (payment_id int, ride_id int, pay_day date, amount numeric(8, 2))
    WITH (autovacuum_enabled = false);

INSERT INTO stations
SELECT s, 'c' || ((s - 1) % 10 + 1) FROM generate_series(1, 50) AS s;

-- 20 days, 1,000 rides a day. Even n: hub station 1. Odd n: round stations 2 to 50.
INSERT INTO rides
SELECT n + 1, s, 'c' || ((s - 1) % 10 + 1), date '2026-03-01' + n / 1000, 2.00 + (n * 37 % 1000) / 100.0
FROM generate_series(0, 19999) AS n,
     LATERAL (SELECT CASE WHEN n % 2 = 0 THEN 1 ELSE 2 + (n - 1) / 2 % 49 END AS s) AS pick;

INSERT INTO payments SELECT ride_id, ride_id, ride_day, fare FROM rides;

CREATE INDEX rides_station ON rides (station_id);
CREATE INDEX rides_day ON rides (ride_day);
CREATE INDEX payments_ride ON payments (ride_id);
CREATE INDEX payments_day ON payments (pay_day);
