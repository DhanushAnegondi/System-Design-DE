-- One upsert statement may not touch the same row twice.
-- step: one_statement
INSERT INTO bikeshare.fct_station_day VALUES (20260930, 3, 7), (20260930, 3, 8)
ON CONFLICT (date_key, station_key) DO UPDATE SET bikes_available = excluded.bikes_available;
