DROP SCHEMA IF EXISTS stalls CASCADE;
CREATE SCHEMA stalls;

-- The stations we expect to hear from, whether or not they ever send.
CREATE TABLE stalls.station (station_id text PRIMARY KEY);
INSERT INTO stalls.station VALUES ('S1'), ('S2'), ('S3'), ('S4');

-- One row per record, keyed by its place in the log, so a record read twice adds nothing.
CREATE TABLE stalls.dock_events (
    topic text NOT NULL,
    partition_id int NOT NULL,
    log_offset bigint NOT NULL,
    station_id text NOT NULL,
    action text NOT NULL,
    event_at timestamptz NOT NULL,
    PRIMARY KEY (topic, partition_id, log_offset)
);

-- A daily result: the days we expect, and what was published.
CREATE TABLE stalls.expected_day (
    day date PRIMARY KEY,
    due_at timestamptz NOT NULL,
    checked_at timestamptz NOT NULL
);

CREATE TABLE stalls.publications (
    day date PRIMARY KEY,
    published_at timestamptz NOT NULL
);

INSERT INTO stalls.expected_day VALUES
('2026-11-16', '2026-11-17 07:00+00', '2026-11-17 07:25+00'),
('2026-11-17', '2026-11-18 07:00+00', '2026-11-18 07:25+00'),
('2026-11-18', '2026-11-19 07:00+00', '2026-11-19 07:05+00'),
('2026-11-19', '2026-11-20 07:00+00', '2026-11-20 06:30+00');

INSERT INTO stalls.publications VALUES
('2026-11-16', '2026-11-17 06:50+00'),
('2026-11-17', '2026-11-18 07:20+00');
