-- DuckDB stand-in for the three PostgreSQL tables.
CREATE TABLE rides (
  ride_id VARCHAR PRIMARY KEY, version INTEGER NOT NULL, fare_cents INTEGER, status VARCHAR NOT NULL
);
CREATE TABLE seen (
  topic VARCHAR, kafka_partition INTEGER, kafka_offset BIGINT, outcome VARCHAR,
  PRIMARY KEY (topic, kafka_partition, kafka_offset)
);
CREATE TABLE parked (
  topic VARCHAR, kafka_partition INTEGER, kafka_offset BIGINT, raw BLOB NOT NULL,
  reason VARCHAR NOT NULL, status VARCHAR NOT NULL,
  PRIMARY KEY (topic, kafka_partition, kafka_offset)
);
