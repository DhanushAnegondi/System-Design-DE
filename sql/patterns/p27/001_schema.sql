-- P27 fixture: 300 rides, day = 2026-03-01 + n / 100, fare = 5 + n % 20, and an up-to-date summary.
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;

CREATE TABLE rides (
    ride_id text PRIMARY KEY,
    ride_day date NOT NULL,
    fare numeric(8, 2) NOT NULL
);

INSERT INTO rides (ride_id, ride_day, fare)
SELECT 'x' || lpad(n::text, 3, '0'), DATE '2026-03-01' + n / 100, 5 + n % 20
FROM generate_series(0, 299) AS n;

CREATE TABLE day_revenue (
    ride_day date PRIMARY KEY,
    rides bigint NOT NULL,
    revenue numeric NOT NULL
);

INSERT INTO day_revenue (ride_day, rides, revenue)
SELECT ride_day, count(*), sum(fare) FROM rides GROUP BY ride_day;
