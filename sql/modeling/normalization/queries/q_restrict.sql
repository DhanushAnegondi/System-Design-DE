-- A station that rides point to cannot be deleted; one with no ride can.
-- step: referenced
DELETE FROM normalization.stations WHERE station_id = 'ST-01';
-- step: unreferenced
DELETE FROM normalization.stations WHERE station_id = 'ST-12';
