-- CHECK (repaired_at >= picked_up_at) is null, so it passes, while pickup is empty.
-- step: no_pickup
INSERT INTO bikeshare.fct_bike_repair (repair_id, bike_key, station_key, reported_at, repaired_at)
VALUES ('RP-901', 1, 1, '2026-09-20 09:00', '2026-09-20 15:00');
-- step: guard
ALTER TABLE bikeshare.fct_bike_repair ADD CONSTRAINT repaired_needs_pickup CHECK (
    repaired_at IS NULL OR (picked_up_at IS NOT NULL AND repaired_at >= picked_up_at)
);
-- step: before_pickup
INSERT INTO bikeshare.fct_bike_repair
    (repair_id, bike_key, station_key, reported_at, picked_up_at, repaired_at)
VALUES ('RP-902', 1, 1, '2026-09-20 09:00', '2026-09-20 12:00', '2026-09-20 11:00');
-- step: valid
INSERT INTO bikeshare.fct_bike_repair
    (repair_id, bike_key, station_key, reported_at, picked_up_at, repaired_at)
VALUES ('RP-903', 1, 1, '2026-09-20 09:00', '2026-09-20 11:00', '2026-09-20 15:00');
