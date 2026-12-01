DROP SCHEMA IF EXISTS envelope CASCADE;
CREATE SCHEMA envelope;

-- Context copied from headers and coordinates sits beside the payload's own columns.
CREATE TABLE envelope.payment (
    event_id text PRIMARY KEY,
    ride_id text NOT NULL,
    amount_cents int NOT NULL,
    producer text,
    schema_version text,
    src_topic text NOT NULL,
    src_partition int NOT NULL,
    src_offset bigint NOT NULL,
    ingested_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- One row per record read, so a redelivery of the same record is known.
CREATE TABLE envelope.outcome (
    src_topic text,
    src_partition int,
    src_offset bigint,
    outcome text NOT NULL,
    reason text,
    PRIMARY KEY (src_topic, src_partition, src_offset)
);

-- For comparison only: no key, one row per delivery.
CREATE TABLE envelope.payment_appended (
    event_id text,
    ride_id text NOT NULL,
    amount_cents int NOT NULL,
    producer text,
    schema_version text,
    src_topic text NOT NULL,
    src_partition int NOT NULL,
    src_offset bigint NOT NULL,
    ingested_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
