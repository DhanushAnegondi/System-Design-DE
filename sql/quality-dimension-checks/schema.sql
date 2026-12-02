-- D1 tables. loads is the only keyed table: one load record per (day, revision).
CREATE TABLE manifests (day DATE, revision INTEGER, ride_count INTEGER, manifest_hash VARCHAR);
CREATE TABLE expected_rides (day DATE, revision INTEGER, ride_id VARCHAR);
CREATE TABLE rides (
    day DATE,
    revision INTEGER,
    ride_id VARCHAR,
    station_id VARCHAR,
    started_at TIMESTAMP,
    ended_at TIMESTAMP,
    fare_cents INTEGER,
    status VARCHAR
);
CREATE TABLE stations (station_id VARCHAR);
CREATE TABLE loads (
    day DATE,
    revision INTEGER,
    manifest_hash VARCHAR,
    loaded_at TIMESTAMP,
    PRIMARY KEY (day, revision)
);
CREATE TABLE results (
    day DATE,
    revision INTEGER,
    check_name VARCHAR,
    failing BIGINT,
    age_minutes BIGINT,
    verdict VARCHAR
);
