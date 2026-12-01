DROP SCHEMA IF EXISTS ordering CASCADE;
CREATE SCHEMA ordering;

CREATE TABLE ordering.bike_status (
    bike_id text PRIMARY KEY,
    seq int NOT NULL,
    status text NOT NULL
);
CREATE TABLE ordering.bike_status_last (
    bike_id text PRIMARY KEY,
    seq int NOT NULL,
    status text NOT NULL
);
CREATE TABLE ordering.held_events (
    topic text,
    partition_no int,
    offset_no bigint,
    bike_id text NOT NULL,
    seq int NOT NULL,
    status text NOT NULL,
    PRIMARY KEY (topic, partition_no, offset_no)
);
