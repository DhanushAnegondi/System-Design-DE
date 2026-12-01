-- A station with no ride cannot be listed on the sheet; the stations table takes it.
-- step: sheet
INSERT INTO normalization.ride_sheet (
    ride_id, member_id, member_email, plan_id, plan_name, plan_monthly_fee, bike_id, bike_type,
    start_station_id, start_station_name, start_zone_id, start_zone, started_at
) VALUES (
    NULL, 'M-001', 'm001@riders.example', 'P-CAS', 'Casual', 0, 'BK-001', 'classic',
    'ST-13', 'Ferry Steps', 'Z-1', 'Harbour', '2026-09-30 08:00'
);
-- step: source
INSERT INTO normalization.stations VALUES ('ST-13', 'Ferry Steps', 'Z-1');
-- step: check
SELECT s.station_id, s.name, count(r.ride_id) AS rides FROM normalization.stations AS s
LEFT JOIN normalization.rides AS r ON s.station_id = r.start_station_id
WHERE s.station_id = 'ST-13' GROUP BY s.station_id;
