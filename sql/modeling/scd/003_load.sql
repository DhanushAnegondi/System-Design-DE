-- step: lock
-- Both loads take this before reading ride times or resolving station keys.
SELECT pg_advisory_xact_lock(hashtext('scd.station_loads'));

-- step: new_batch
INSERT INTO scd.load_batch (batch_id, input_hash)
VALUES (%s, %s)
ON CONFLICT DO NOTHING
RETURNING batch_id;

-- step: batch_hash
SELECT input_hash
FROM scd.load_batch
WHERE batch_id = %s;

-- step: outcomes
SELECT
    input_no,
    station_id,
    outcome
FROM scd.load_outcome
WHERE batch_id = %s
ORDER BY input_no;

-- step: input_table
CREATE TEMPORARY TABLE scd_input (
    input_no integer,
    station_id text,
    source_version integer,
    effective_at timestamptz,
    op text,
    station_name text,
    capacity integer,
    zone_name text,
    depot_name text,
    opened_on date,
    row_hash text
) ON COMMIT DROP;

-- step: input
INSERT INTO scd_input
VALUES (
    %(input_no)s, %(station_id)s, %(source_version)s, %(effective_at)s, %(op)s,
    %(station_name)s, %(capacity)s, %(zone_name)s, %(depot_name)s, %(opened_on)s, %(row_hash)s
);

-- step: decide
-- Reads the current version and its depot pair before any row changes.
CREATE TEMPORARY TABLE scd_decision ON COMMIT DROP AS
WITH joined AS (
    SELECT
        i.*,
        s.source_version AS stored_version,
        s.row_hash AS stored_hash,
        d.station_key IS NULL AS is_new,
        d.valid_from AS current_from,
        d.opened_on AS current_opened_on,
        d.station_name AS current_name,
        d.capacity AS current_capacity,
        d.zone_name AS current_zone,
        d.depot_name AS current_depot,
        d.previous_depot_name AS current_previous,
        d.is_active AS current_active
    FROM scd_input AS i
    LEFT JOIN scd.station_state AS s ON i.station_id = s.station_id
    LEFT JOIN scd.dim_station AS d ON i.station_id = d.station_id AND d.is_current
),

target AS (
    SELECT
        input_no,
        station_id,
        source_version,
        effective_at,
        row_hash,
        stored_version,
        stored_hash,
        is_new,
        current_from,
        op,
        op <> 'delete' AS is_active,
        CASE WHEN op = 'delete' THEN current_name ELSE station_name END AS station_name,
        CASE WHEN op = 'delete' THEN current_capacity ELSE capacity END AS capacity,
        CASE WHEN op = 'delete' THEN current_zone ELSE zone_name END AS zone_name,
        CASE
            WHEN is_new THEN depot_name
            WHEN op = 'delete' THEN current_depot
            ELSE depot_name
        END AS depot_name,
        CASE
            WHEN is_new THEN NULL
            WHEN op <> 'delete' AND depot_name IS DISTINCT FROM current_depot THEN current_depot
            ELSE current_previous
        END AS previous_depot_name,
        CASE WHEN is_new THEN opened_on ELSE current_opened_on END AS opened_on,
        NOT is_new AND op <> 'delete' AND opened_on IS DISTINCT FROM current_opened_on
            AS fixed_changed,
        NOT is_new AND (
            op <> 'delete' AND (
                capacity IS DISTINCT FROM current_capacity
                OR zone_name IS DISTINCT FROM current_zone
                OR NOT current_active
            )
            OR op = 'delete' AND current_active
        ) AS versioning
    FROM joined
)

SELECT
    t.*,
    CASE
        WHEN t.source_version < t.stored_version THEN 'stale'
        WHEN t.source_version = t.stored_version AND t.row_hash = t.stored_hash THEN 'duplicate'
        WHEN t.source_version = t.stored_version THEN 'conflict'
        WHEN t.is_new AND t.op = 'delete' THEN 'unknown_station'
        WHEN t.effective_at <= t.current_from THEN 'late_change'
        WHEN t.versioning AND EXISTS (
            SELECT 1
            FROM scd.fct_ride AS f
            INNER JOIN scd.dim_station AS k ON f.station_key = k.station_key
            WHERE k.station_id = t.station_id AND f.started_at >= t.effective_at
        ) THEN 'late_change'
        ELSE 'applied'
    END AS outcome
FROM target AS t;

-- step: hold
INSERT INTO scd.held_input (batch_id, station_id, source_version, input, reason)
SELECT
    %s AS batch_id,
    i.station_id,
    i.source_version,
    to_jsonb(i) AS input,
    CASE WHEN d.outcome = 'applied' THEN 'fixed_attribute' ELSE d.outcome END AS reason
FROM scd_decision AS d
INNER JOIN scd_input AS i ON d.input_no = i.input_no
WHERE
    d.outcome IN ('late_change', 'unknown_station')
    OR (d.outcome = 'applied' AND d.fixed_changed);

-- step: close
MERGE INTO scd.dim_station AS t
USING (SELECT * FROM scd_decision WHERE outcome = 'applied') AS s
ON t.station_id = s.station_id AND t.is_current
WHEN MATCHED AND (
    t.capacity IS DISTINCT FROM s.capacity
    OR t.zone_name IS DISTINCT FROM s.zone_name
    OR t.is_active IS DISTINCT FROM s.is_active
) THEN
    UPDATE SET valid_to = s.effective_at, is_current = FALSE;

-- step: insert
-- A new station, or a station whose current version the MERGE just closed.
INSERT INTO scd.dim_station (
    station_id, opened_on, station_name, capacity, zone_name, depot_name,
    previous_depot_name, valid_from, is_current, is_active
)
SELECT
    s.station_id,
    s.opened_on,
    s.station_name,
    s.capacity,
    s.zone_name,
    s.depot_name,
    s.previous_depot_name,
    s.effective_at,
    TRUE AS is_current,
    s.is_active
FROM scd_decision AS s
WHERE
    s.outcome = 'applied'
    AND NOT EXISTS (
        SELECT 1
        FROM scd.dim_station AS d
        WHERE d.station_id = s.station_id AND d.is_current
    );

-- step: overwrite
-- Name is type 1 and the depot pair type 3: the same on every version.
UPDATE scd.dim_station AS d
SET
    station_name = s.station_name,
    depot_name = s.depot_name,
    previous_depot_name = s.previous_depot_name
FROM scd_decision AS s
WHERE s.outcome = 'applied' AND d.station_id = s.station_id;

-- step: advance
INSERT INTO scd.station_state (station_id, source_version, row_hash)
SELECT
    station_id,
    source_version,
    row_hash
FROM scd_decision
WHERE outcome = 'applied'
ON CONFLICT (station_id) DO UPDATE
SET source_version = excluded.source_version, row_hash = excluded.row_hash;

-- step: record
INSERT INTO scd.load_outcome (batch_id, input_no, station_id, outcome)
SELECT
    %s AS batch_id,
    input_no,
    station_id,
    outcome
FROM scd_decision;

-- step: match_rides
SELECT
    r.ride_id,
    count(d.station_key) AS station_keys,
    min(d.station_key) AS station_key,
    bool_and(d.is_active) AS is_active
FROM scd.stg_ride AS r
LEFT JOIN scd.dim_station AS d
    ON
        r.station_id = d.station_id
        AND d.valid_from <= r.started_at
        AND r.started_at < d.valid_to
WHERE r.ride_id = ANY(%s)
GROUP BY r.ride_id
ORDER BY r.ride_id;

-- step: fact
INSERT INTO scd.fct_ride (ride_id, station_key, started_at)
SELECT
    ride_id,
    %s AS station_key,
    started_at
FROM scd.stg_ride
WHERE ride_id = %s
ON CONFLICT (ride_id) DO NOTHING;

-- step: hold_ride
INSERT INTO scd.held_ride (ride_id, reason)
VALUES (%s, %s)
ON CONFLICT (ride_id) DO NOTHING;
