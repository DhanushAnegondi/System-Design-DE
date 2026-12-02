DROP SCHEMA IF EXISTS dedup CASCADE;
CREATE SCHEMA dedup;

CREATE TABLE dedup.seen (
    event_id text PRIMARY KEY,
    first_received_at timestamptz NOT NULL,
    content_hash text NOT NULL
);
CREATE TABLE dedup.readings (
    topic text,
    partition_no int,
    offset_no bigint,
    event_id text NOT NULL,
    sensor_id text NOT NULL,
    measured_at timestamptz NOT NULL,
    temperature numeric(4, 1) NOT NULL,
    received_at timestamptz NOT NULL,
    CONSTRAINT readings_pkey PRIMARY KEY (topic, partition_no, offset_no)
);
CREATE TABLE dedup.outcome (
    topic text,
    partition_no int,
    offset_no bigint,
    event_id text NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('accepted', 'repeat', 'conflict')),
    content jsonb, -- kept for a conflict only
    PRIMARY KEY (topic, partition_no, offset_no)
);
CREATE TABLE dedup.position (
    topic text,
    partition_no int,
    next_offset bigint NOT NULL,
    PRIMARY KEY (topic, partition_no)
);
