-- M1: the wide sheet, one row per ride, built once from the source. Never refreshed.
-- step: create
CREATE TABLE normalization.ride_sheet (
    ride_id text PRIMARY KEY,
    member_id text NOT NULL,
    member_email text NOT NULL,
    member_name text,
    plan_id text NOT NULL,
    plan_name text NOT NULL,
    plan_monthly_fee numeric(8, 2) NOT NULL,
    bike_id text NOT NULL,
    bike_type text NOT NULL,
    start_station_id text NOT NULL,
    start_station_name text NOT NULL,
    start_zone_id text NOT NULL,
    start_zone text NOT NULL,
    end_station_id text,
    end_station_name text,
    end_zone_id text,
    end_zone text,
    started_at timestamp NOT NULL,
    ended_at timestamp,
    fare numeric(8, 2)
);
-- step: build
INSERT INTO normalization.ride_sheet
SELECT
    r.ride_id, m.member_id, m.email, m.name, p.plan_id, p.name, p.monthly_fee,
    b.bike_id, b.bike_type, s.station_id, s.name, z.zone_id, z.name,
    e.station_id, e.name, ez.zone_id, ez.name, r.started_at, r.ended_at, r.fare
FROM normalization.rides AS r
LEFT JOIN normalization.members AS m ON r.member_id = m.member_id
LEFT JOIN normalization.plans AS p ON m.plan_id = p.plan_id
LEFT JOIN normalization.bikes AS b ON r.bike_id = b.bike_id
LEFT JOIN normalization.stations AS s ON r.start_station_id = s.station_id
LEFT JOIN normalization.zones AS z ON s.zone_id = z.zone_id
LEFT JOIN normalization.stations AS e ON r.end_station_id = e.station_id
LEFT JOIN normalization.zones AS ez ON e.zone_id = ez.zone_id;
