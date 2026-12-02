DROP SCHEMA IF EXISTS visits CASCADE;
CREATE SCHEMA visits;

-- One row per event ID: a second delivery of an ID never adds a row.
CREATE TABLE visits.events (
    event_id text PRIMARY KEY,
    rider_id text NOT NULL,
    event_at timestamptz NOT NULL
);
CREATE INDEX ON visits.events (rider_id, event_at);

-- Deliveries waiting for a run; the run takes them out.
CREATE TABLE visits.new_events (
    event_id text NOT NULL,
    rider_id text NOT NULL,
    event_at timestamptz NOT NULL
);

CREATE TABLE visits.sessions (
    rider_id text NOT NULL,
    session_start timestamptz NOT NULL,
    session_end timestamptz NOT NULL,
    events int NOT NULL,
    PRIMARY KEY (rider_id, session_start)
);

-- A known event ID that arrived with another rider or time, kept for a person.
CREATE TABLE visits.held_events (
    event_id text NOT NULL,
    rider_id text NOT NULL,
    event_at timestamptz NOT NULL,
    PRIMARY KEY (event_id, rider_id, event_at)
);
