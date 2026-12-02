-- M1: the bike-share app's own tables in third normal form.
DROP SCHEMA IF EXISTS normalization CASCADE;
CREATE SCHEMA normalization;
SET search_path TO normalization;

CREATE TABLE plans (
    plan_id text PRIMARY KEY,
    name text NOT NULL,
    monthly_fee numeric(8, 2) NOT NULL CHECK (monthly_fee >= 0)
);
CREATE TABLE members (
    member_id text PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text,
    plan_id text NOT NULL REFERENCES plans
);
CREATE TABLE zones (
    zone_id text PRIMARY KEY,
    name text NOT NULL
);
CREATE TABLE stations (
    station_id text PRIMARY KEY,
    name text NOT NULL,
    zone_id text NOT NULL REFERENCES zones
);
CREATE TABLE bikes (
    bike_id text PRIMARY KEY,
    bike_type text NOT NULL
);
CREATE TABLE rides (
    ride_id text PRIMARY KEY,
    member_id text NOT NULL REFERENCES members,
    bike_id text NOT NULL REFERENCES bikes,
    start_station_id text NOT NULL REFERENCES stations ON DELETE RESTRICT,
    end_station_id text REFERENCES stations ON DELETE RESTRICT,
    started_at timestamp NOT NULL,
    ended_at timestamp,
    fare numeric(8, 2),
    CHECK (ended_at > started_at),
    -- End station, end time and fare are all present or all missing.
    CHECK (
        (end_station_id IS NULL AND ended_at IS NULL AND fare IS NULL)
        OR (end_station_id IS NOT NULL AND ended_at IS NOT NULL AND fare IS NOT NULL)
    )
);
