-- M1: the flattened station copy analysts read, and its load. One transaction, one loader;
-- no source writes while it runs (assumed). Rows are never deleted.
-- step: create
CREATE TABLE normalization.dim_station (
    station_id text PRIMARY KEY,
    name text NOT NULL,
    zone_id text NOT NULL,
    zone_name text NOT NULL,
    in_source boolean NOT NULL
);
-- step: upsert
INSERT INTO normalization.dim_station
SELECT s.station_id, s.name, z.zone_id, z.name, true
FROM normalization.stations AS s
INNER JOIN normalization.zones AS z ON s.zone_id = z.zone_id
ON CONFLICT (station_id) DO UPDATE
SET name = excluded.name, zone_id = excluded.zone_id,
    zone_name = excluded.zone_name, in_source = true;
-- step: retire
UPDATE normalization.dim_station AS d SET in_source = false
WHERE NOT EXISTS (
    SELECT 1 FROM normalization.stations AS s WHERE s.station_id = d.station_id
);
-- step: rows
SELECT station_id, name, zone_id, zone_name, in_source
FROM normalization.dim_station ORDER BY station_id;
-- step: missing_or_extra
SELECT station_id FROM (
    (SELECT station_id FROM normalization.dim_station WHERE in_source
     EXCEPT SELECT station_id FROM normalization.stations)
    UNION ALL
    (SELECT station_id FROM normalization.stations
     EXCEPT SELECT station_id FROM normalization.dim_station WHERE in_source)
) AS d;
-- step: dead_in_source
SELECT d.station_id FROM normalization.dim_station AS d
INNER JOIN normalization.stations AS s ON d.station_id = s.station_id
WHERE NOT d.in_source;
-- step: stale
SELECT d.station_id FROM normalization.dim_station AS d
INNER JOIN normalization.stations AS s ON d.station_id = s.station_id
INNER JOIN normalization.zones AS z ON s.zone_id = z.zone_id
WHERE d.in_source
    AND (d.name, d.zone_id, d.zone_name) IS DISTINCT FROM (s.name, z.zone_id, z.name);
