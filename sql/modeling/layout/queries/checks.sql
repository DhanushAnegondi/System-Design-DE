-- step: add_ride_dated_2027
INSERT INTO monthly.fct_ride VALUES ('r901', 1, 1, 1, '2026-12-31', '2027-01-01 08:00', 3.00)

-- step: same_id_plain
INSERT INTO plain.fct_ride VALUES ('r165', 2, 21, 5, '2026-06-15', '2026-07-01 00:05', 4.00)

-- step: same_id_monthly
INSERT INTO monthly.fct_ride VALUES ('r165', 2, 21, 5, '2026-06-15', '2026-07-01 00:05', 4.00)
ON CONFLICT (ride_id, started_at) DO UPDATE SET version = EXCLUDED.version, fare = EXCLUDED.fare

-- step: count_for_id
SELECT count(*) FROM monthly.fct_ride WHERE ride_id = 'r165'

-- step: between_the_30th
SELECT timestamp '2026-06-30 09:00' BETWEEN '2026-06-01' AND '2026-06-30'

-- step: range_the_30th
SELECT timestamp '2026-06-30 09:00' >= '2026-06-01' AND timestamp '2026-06-30 09:00' < '2026-07-01'

-- step: cutoff
SELECT (date '2026-11-27' - interval '24 months')::date
