-- ST-02 on 2026-09-23 already has a row under version key 3.
-- step: same_version
INSERT INTO bikeshare.fct_station_day VALUES (20260923, 3, 1);
-- step: other_version
INSERT INTO bikeshare.fct_station_day VALUES (20260923, 2, 1);
