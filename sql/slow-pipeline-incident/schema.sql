-- DuckDB stand-in for the raw copy, the two count tables (one writer each) and the map's view.
CREATE TABLE ride_events (event_id VARCHAR, station_id VARCHAR, ended_at TIMESTAMP);
CREATE TABLE station_minute_counts (
  station_id VARCHAR, window_start TIMESTAMP, rides BIGINT
);
CREATE TABLE station_minute_counts_v2 (
  station_id VARCHAR, window_start TIMESTAMP, rides BIGINT
);
CREATE VIEW station_counts AS
SELECT station_id, window_start, rides FROM station_minute_counts;
