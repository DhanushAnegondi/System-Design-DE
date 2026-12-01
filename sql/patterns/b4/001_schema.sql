-- Run before every case: the eight raw rows, three stations, and old report rows for the day.
DROP SCHEMA IF EXISTS b4 CASCADE;
CREATE SCHEMA b4;

CREATE TABLE b4.raw_rides (
    row_no int, ride_day date, ride_id text, station_id text, fare text
);
CREATE TABLE b4.stations (station_id text, station_name text);
CREATE TABLE b4.totals (
    ride_day date, station_key text, station_name text, rides int, revenue numeric(10, 2),
    PRIMARY KEY (ride_day, station_key)
);
CREATE TABLE b4.rejects (
    ride_day date, row_no int, ride_id text, station_id text, fare text, reason text
);
CREATE TABLE b4.held (ride_day date, ride_id text, station_id text, fare numeric(8, 2));

INSERT INTO b4.raw_rides VALUES
    (1, '2026-03-08', 'r1', 's1', '4.00'),
    (2, '2026-03-08', 'r2', 's1', '3,00'),
    (3, '2026-03-08', 'r3', 's2', '6.00'),
    (4, '2026-03-08', 'r4', 'S2 ', '5.00'),
    (5, '2026-03-08', 'r1', 's1', '4.00'),
    (6, '2026-03-08', 'r5', 's9', '2.00'),
    (7, '2026-03-08', 'r6', 's2', '-3.00'),
    (8, '2026-03-08', 'r7', 's1', '');

INSERT INTO b4.stations VALUES ('s1', 'Harbour'), ('s2', 'Market'), ('s3', 'Hill');

INSERT INTO b4.totals VALUES ('2026-03-08', 's1', 'Harbour', 9, 99.00);
INSERT INTO b4.rejects VALUES ('2026-03-08', 99, 'old', 's1', 'x', 'old reason');
INSERT INTO b4.held VALUES ('2026-03-08', 'old-ride', 's1', 9.00);
