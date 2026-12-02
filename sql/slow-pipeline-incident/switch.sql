CREATE OR REPLACE VIEW station_counts AS
SELECT station_id, window_start, rides FROM station_minute_counts
WHERE window_start < TIMESTAMP '2026-11-27 17:00:00'
UNION ALL
SELECT station_id, window_start, rides FROM station_minute_counts_v2
WHERE window_start >= TIMESTAMP '2026-11-27 17:00:00';
