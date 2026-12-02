-- Rows changed to rename ST-11, in the sheet and in the normalized model.
-- step: sheet
UPDATE normalization.ride_sheet SET start_station_name = 'Tanner Gate'
WHERE start_station_id = 'ST-11';
-- step: stations
UPDATE normalization.stations SET name = 'Tanner Gate' WHERE station_id = 'ST-11';
