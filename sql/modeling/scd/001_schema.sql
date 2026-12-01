SET TIME ZONE 'UTC';

CREATE EXTENSION IF NOT EXISTS btree_gist;

DROP SCHEMA IF EXISTS scd CASCADE;
CREATE SCHEMA scd;

CREATE TABLE scd.dim_station (
    station_key bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    station_id text NOT NULL,
    opened_on date NOT NULL,
    station_name text NOT NULL,
    capacity integer NOT NULL,
    zone_name text NOT NULL,
    depot_name text NOT NULL,
    previous_depot_name text,
    valid_from timestamptz NOT NULL,
    valid_to timestamptz NOT NULL DEFAULT 'infinity',
    is_current boolean NOT NULL,
    is_active boolean NOT NULL,
    CHECK (valid_from < valid_to),
    CHECK (is_current = (valid_to = 'infinity'))
);

CREATE UNIQUE INDEX dim_station_one_current ON scd.dim_station (station_id)
WHERE is_current;

ALTER TABLE scd.dim_station ADD CONSTRAINT dim_station_no_overlap
EXCLUDE USING gist (station_id WITH =, tstzrange(valid_from, valid_to) WITH &&);

CREATE TABLE scd.station_state (
    station_id text PRIMARY KEY,
    source_version integer NOT NULL,
    row_hash text NOT NULL
);

CREATE TABLE scd.load_batch (
    batch_id text PRIMARY KEY,
    input_hash text NOT NULL
);

CREATE TABLE scd.load_outcome (
    batch_id text NOT NULL REFERENCES scd.load_batch,
    input_no integer NOT NULL,
    station_id text NOT NULL,
    outcome text NOT NULL,
    PRIMARY KEY (batch_id, input_no)
);

CREATE TABLE scd.held_input (
    batch_id text NOT NULL,
    station_id text NOT NULL,
    source_version integer NOT NULL,
    input jsonb NOT NULL,
    reason text NOT NULL
);

CREATE TABLE scd.stg_ride (
    ride_id text PRIMARY KEY,
    station_id text NOT NULL,
    started_at timestamptz NOT NULL
);

CREATE TABLE scd.fct_ride (
    ride_id text PRIMARY KEY,
    station_key bigint NOT NULL REFERENCES scd.dim_station,
    started_at timestamptz NOT NULL
);

CREATE TABLE scd.held_ride (
    ride_id text PRIMARY KEY,
    reason text NOT NULL
);

CREATE TABLE scd.seed_change (
    batch_id text NOT NULL,
    station_id text NOT NULL,
    source_version integer NOT NULL,
    effective_at timestamptz NOT NULL,
    op text NOT NULL,
    station_name text NOT NULL,
    capacity integer NOT NULL,
    zone_name text NOT NULL,
    depot_name text NOT NULL,
    opened_on date NOT NULL,
    PRIMARY KEY (batch_id, station_id)
);
