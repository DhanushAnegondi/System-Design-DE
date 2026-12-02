-- The nominated night (2026-09-30, ST-02) for the reload walk; the load is 003_snapshot_load.sql.
-- step: remove_load
DELETE FROM grain.station_night_load WHERE date_key = 20260930 AND station_id = 'ST-02';
-- step: remove_fact
DELETE FROM bikeshare.fct_station_day WHERE date_key = 20260930 AND station_key = 3;
-- step: stored
SELECT station_key, bikes_available, source_revision FROM grain.station_night_load
WHERE date_key = 20260930 AND station_id = 'ST-02';
-- step: fact
SELECT station_key, bikes_available FROM bikeshare.fct_station_day
WHERE date_key = 20260930 AND station_key IN (2, 3);
-- step: rejected
SELECT source_revision, bikes_available, reason FROM grain.station_night_rejected
WHERE date_key = 20260930 AND station_id = 'ST-02' ORDER BY 1, 2, 3;
-- step: unconditional
INSERT INTO bikeshare.fct_station_day VALUES (20260930, 3, %(bikes)s)
ON CONFLICT (date_key, station_key) DO UPDATE SET bikes_available = excluded.bikes_available;
