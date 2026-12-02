DROP SCHEMA IF EXISTS events CASCADE;
CREATE SCHEMA events;

-- The body as received. received_at is set by the fixture, not by a clock.
CREATE TABLE events.raw_delivery (
    ingest_id integer PRIMARY KEY,
    received_at timestamptz NOT NULL,
    body_text text NOT NULL
);

CREATE TABLE events.outcome (
    ingest_id integer PRIMARY KEY REFERENCES events.raw_delivery,
    schema_version integer NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('accepted', 'duplicate', 'held', 'rejected')),
    reason text
);

-- Grain: one row per event ID.
CREATE TABLE events.event (
    event_id text PRIMARY KEY,
    event_type text NOT NULL,
    device_id text NOT NULL,
    shop_id text NOT NULL,
    sent_at timestamptz NOT NULL,
    door_open_s integer NOT NULL,
    body jsonb NOT NULL,
    schema_version integer GENERATED ALWAYS AS ((body ->> 'schema_version')::integer) STORED
);

-- Grain: one row per device, probe and reading time.
CREATE TABLE events.reading (
    device_id text NOT NULL,
    probe text NOT NULL,
    read_at timestamptz NOT NULL,
    temp_c numeric,
    event_id text NOT NULL REFERENCES events.event,
    PRIMARY KEY (device_id, probe, read_at)
);
