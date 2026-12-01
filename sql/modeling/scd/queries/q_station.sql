-- step: rows
SELECT
    to_char(valid_from, 'YYYY-MM-DD') AS valid_from,
    CASE WHEN valid_to = 'infinity' THEN 'open' ELSE to_char(valid_to, 'YYYY-MM-DD') END AS valid_to,
    station_name,
    capacity,
    zone_name,
    depot_name,
    previous_depot_name,
    opened_on,
    is_current,
    is_active
FROM scd.dim_station
WHERE station_id = %s
ORDER BY dim_station.valid_from;

-- step: held
SELECT
    station_id,
    source_version,
    reason
FROM scd.held_input
WHERE station_id = %s
ORDER BY source_version, reason;

-- step: version
SELECT source_version
FROM scd.station_state
WHERE station_id = %s;

-- step: gaps
-- Each version must start where the previous one ends; neither constraint checks this.
SELECT
    station_id,
    to_char(valid_to, 'YYYY-MM-DD') AS ends,
    to_char(next_from, 'YYYY-MM-DD') AS next_starts
FROM (
    SELECT
        station_id,
        valid_to,
        lead(valid_from) OVER (PARTITION BY station_id ORDER BY valid_from) AS next_from
    FROM scd.dim_station
) AS v
WHERE next_from IS NOT NULL AND next_from <> valid_to
ORDER BY station_id, valid_to;

-- step: boundary
SELECT to_char(valid_from, 'YYYY-MM-DD') AS valid_from
FROM scd.dim_station
WHERE station_id = 'S1' AND tstzrange(valid_from, valid_to) @> timestamptz '2026-07-10 00:00:00+00';

-- step: second_current
INSERT INTO scd.dim_station (
    station_id, opened_on, station_name, capacity, zone_name, depot_name, valid_from,
    is_current, is_active
)
VALUES ('S1', '2026-06-01', 'x', 1, 'x', 'x', '2026-08-01', TRUE, TRUE);

-- step: overlap
INSERT INTO scd.dim_station (
    station_id, opened_on, station_name, capacity, zone_name, depot_name, valid_from, valid_to,
    is_current, is_active
)
VALUES ('S1', '2026-06-01', 'x', 1, 'x', 'x', '2026-06-15', '2026-07-01', FALSE, TRUE);

-- step: plant_gap
UPDATE scd.dim_station
SET valid_to = '2026-07-09'
WHERE station_id = 'S1' AND valid_from = '2026-06-01';

-- step: seeded_outcomes
SELECT
    batch_id,
    outcome,
    count(*) AS inputs
FROM scd.load_outcome
WHERE batch_id LIKE 'seed-%'
GROUP BY batch_id, outcome
ORDER BY batch_id, outcome;

-- step: seeded_versions
SELECT
    station_id,
    to_char(valid_from, 'YYYY-MM-DD') AS valid_from,
    depot_name,
    previous_depot_name
FROM scd.dim_station
WHERE station_id LIKE 'ST-%'
ORDER BY station_id, dim_station.valid_from;

-- step: seeded_rides
SELECT
    f.ride_id,
    d.station_id,
    to_char(d.valid_from, 'YYYY-MM-DD') AS version_from
FROM scd.fct_ride AS f
INNER JOIN scd.dim_station AS d ON f.station_key = d.station_key
WHERE f.ride_id LIKE 'R-%'
ORDER BY f.ride_id;
