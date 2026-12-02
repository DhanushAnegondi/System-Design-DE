-- DuckDB stand-in for the three tables. No keys: a standard Snowflake table does not enforce them.
CREATE TABLE silver_rides (
  ride_id VARCHAR, ride_date DATE, station_id VARCHAR, fare_cents INTEGER, version INTEGER
);
CREATE TABLE stations (station_id VARCHAR, station_name VARCHAR, updated_at TIMESTAMP);
CREATE TABLE gold_rides (
  ride_id VARCHAR, ride_date DATE, station_id VARCHAR, station_name VARCHAR,
  fare_cents INTEGER, version INTEGER
);
