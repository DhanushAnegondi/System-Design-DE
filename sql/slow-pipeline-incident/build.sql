-- Stand-ins for the two jobs, built from the raw events by plain SQL.
-- The old job is behind: it holds minutes 16:55 to 17:02, and S7 at 17:00 is one low.
INSERT INTO station_minute_counts
SELECT station_id, date_trunc('minute', ended_at), count(*)
FROM ride_events
WHERE ended_at < TIMESTAMP '2026-11-27 17:03:00'
GROUP BY 1, 2;
UPDATE station_minute_counts SET rides = rides - 1
WHERE station_id = 'S7' AND window_start = TIMESTAMP '2026-11-27 17:00:00';
-- The new job keeps minutes from 17:00 only.
INSERT INTO station_minute_counts_v2
SELECT station_id, date_trunc('minute', ended_at), count(*)
FROM ride_events
WHERE ended_at >= TIMESTAMP '2026-11-27 17:00:00' AND ended_at < TIMESTAMP '2026-11-27 17:05:00'
GROUP BY 1, 2;
