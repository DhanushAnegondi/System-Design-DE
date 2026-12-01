-- One of ST-11's two rides gets a new station name; the other keeps the old one.
-- step: before
SELECT ride_id, start_station_id, start_station_name FROM normalization.ride_sheet
WHERE start_station_id = 'ST-11' ORDER BY ride_id;
-- step: update
UPDATE normalization.ride_sheet SET start_station_name = 'Tanner Gate' WHERE ride_id = 'R-0001';
-- step: after
SELECT ride_id, start_station_id, start_station_name FROM normalization.ride_sheet
WHERE start_station_id = 'ST-11' ORDER BY ride_id;
