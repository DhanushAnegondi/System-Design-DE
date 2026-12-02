-- M2: turned-away attempts (factless) and the load tables, on top of bike-share/001 and 002.
CREATE SCHEMA grain;

CREATE TABLE grain.fct_dock_turnaway (
    turnaway_id text PRIMARY KEY,
    date_key integer NOT NULL REFERENCES bikeshare.dim_date,
    station_key integer NOT NULL REFERENCES bikeshare.dim_station,
    member_key integer NOT NULL REFERENCES bikeshare.dim_member,
    tried_at timestamp NOT NULL
);
COMMENT ON TABLE grain.fct_dock_turnaway IS 'One row per attempt turned away at a station.';
-- Every variant that was not accepted. One loader at a time (assumed).
CREATE TABLE grain.dock_turnaway_conflict (
    turnaway_id text NOT NULL,
    date_key integer NOT NULL,
    station_key integer NOT NULL,
    member_key integer NOT NULL,
    tried_at timestamp NOT NULL,
    PRIMARY KEY (turnaway_id, date_key, station_key, member_key, tried_at)
);

CREATE TABLE grain.station_night_load (
    date_key integer,
    station_id text,
    station_key integer NOT NULL,
    source_revision integer NOT NULL,
    bikes_available integer NOT NULL,
    PRIMARY KEY (date_key, station_id)
);
CREATE TABLE grain.station_night_rejected (
    date_key integer,
    station_id text,
    source_revision integer,
    bikes_available integer,
    reason text,
    -- Each distinct rejected proposal and reason, once.
    PRIMARY KEY (date_key, station_id, source_revision, bikes_available, reason)
);

CREATE TABLE grain.repair_milestone_conflict (
    repair_id text,
    milestone text,
    proposed_at timestamp,
    PRIMARY KEY (repair_id, milestone, proposed_at)
);

-- Revision 0 for the 112 existing nights. Fails if any night has a station twice.
INSERT INTO grain.station_night_load
SELECT f.date_key, s.station_id, f.station_key, 0, f.bikes_available
FROM bikeshare.fct_station_day AS f
INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key;
