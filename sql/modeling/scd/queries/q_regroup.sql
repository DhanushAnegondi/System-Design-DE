-- step: rides
SELECT
    f.ride_id,
    d.zone_name
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
WHERE d.station_id = 'S1'
ORDER BY f.ride_id;

-- step: type2_at_ride_time
SELECT
    d.zone_name,
    count(*) AS rides
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
WHERE d.station_id = 'S1'
GROUP BY d.zone_name
ORDER BY d.zone_name;

-- step: by_current_zone
SELECT
    c.zone_name,
    count(*) AS rides
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
INNER JOIN scd.dim_station AS c ON d.station_id = c.station_id AND c.is_current
WHERE d.station_id = 'S1'
GROUP BY c.zone_name
ORDER BY c.zone_name;

-- step: type1_table
CREATE TEMPORARY TABLE station_type1 AS
SELECT
    'S1'::text AS station_id,
    'Harbor'::text AS zone_name;

-- step: type1_change
UPDATE station_type1
SET zone_name = 'Old Town'
WHERE station_id = 'S1';

-- step: type1_overwrite
SELECT
    t.zone_name,
    count(*) AS rides
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
INNER JOIN station_type1 AS t ON d.station_id = t.station_id
GROUP BY t.zone_name
ORDER BY t.zone_name;

-- step: type3_table
CREATE TEMPORARY TABLE station_type3 AS
SELECT
    'S1'::text AS station_id,
    'Harbor'::text AS zone_name,
    NULL::text AS previous_zone_name;

-- step: type3_change
UPDATE station_type3
SET previous_zone_name = zone_name, zone_name = 'Old Town'
WHERE station_id = 'S1';

-- step: type3_current
SELECT
    t.zone_name,
    count(*) AS rides
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
INNER JOIN station_type3 AS t ON d.station_id = t.station_id
GROUP BY t.zone_name
ORDER BY t.zone_name;

-- step: type3_previous
SELECT
    t.previous_zone_name,
    count(*) AS rides
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
INNER JOIN station_type3 AS t ON d.station_id = t.station_id
GROUP BY t.previous_zone_name
ORDER BY t.previous_zone_name;

-- step: layout_current
-- Our design: current values in one table.
SELECT
    station_id,
    station_name,
    capacity,
    zone_name
FROM scd.dim_station
WHERE station_id = 'S1' AND is_current;

-- step: layout_history
-- Our design: the history table beside it.
SELECT
    station_id,
    to_char(valid_from, 'YYYY-MM-DD') AS valid_from,
    to_char(valid_to, 'YYYY-MM-DD') AS valid_to,
    capacity,
    zone_name
FROM scd.dim_station
WHERE station_id = 'S1' AND NOT is_current
ORDER BY dim_station.valid_from;

-- step: layout_versioned_with_current
-- Our design: every version also carries the current value.
SELECT
    v.station_id,
    to_char(v.valid_from, 'YYYY-MM-DD') AS valid_from,
    v.zone_name,
    c.zone_name AS current_zone_name
FROM scd.dim_station AS v
INNER JOIN scd.dim_station AS c ON v.station_id = c.station_id AND c.is_current
WHERE v.station_id = 'S1'
ORDER BY v.valid_from;
