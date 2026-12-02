-- One PostgreSQL stands for source and warehouse; the loader uses separate connections.
DROP SCHEMA IF EXISTS p01_src CASCADE;
DROP SCHEMA IF EXISTS p01_tgt CASCADE;
CREATE SCHEMA p01_src;
CREATE SCHEMA p01_tgt;

-- Stamps are set by the capture script, not by a clock.
CREATE TABLE p01_src.rides (
    ride_id text PRIMARY KEY,
    fare numeric(8, 2) NOT NULL,
    updated_at timestamptz NOT NULL,
    version integer NOT NULL
);

CREATE TABLE p01_tgt.rides_full (LIKE p01_src.rides INCLUDING ALL);

CREATE TABLE p01_tgt.rides_inc (
    LIKE p01_src.rides INCLUDING ALL,
    is_deleted boolean NOT NULL DEFAULT false
);

CREATE TABLE p01_tgt.watermark (
    job text PRIMARY KEY,
    updated_at timestamptz
);
INSERT INTO p01_tgt.watermark (job) VALUES ('rides');

CREATE TABLE p01_tgt.load_conflicts (
    conflict_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_id text NOT NULL,
    version integer NOT NULL,
    fare numeric(8, 2) NOT NULL,
    updated_at timestamptz NOT NULL,
    found_by text NOT NULL
);
