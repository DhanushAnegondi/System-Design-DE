-- A8 real-time OLAP: the statements scripts/capture_a8.py runs on ClickHouse, in order. A step can hold several
-- statements, each ending in a semicolon. The page prints some steps as written here, less comments
-- (site/tests/component/olap-engines-clickhouse-druid-pinot.test.tsx).

-- step: schema
CREATE TABLE ride_events (
  station_id UInt16,
  event_time DateTime('UTC'),
  ride_id    UInt64,
  rider_id   UInt32,
  bike_type  LowCardinality(String)
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(event_time)
ORDER BY (station_id, event_time)
SETTINGS index_granularity = 8192, non_replicated_deduplication_window = 100,
         min_parts_to_merge_at_once = 1000;

-- step: rollup
CREATE TABLE rides_by_hour (
  station_id UInt16,
  hour       DateTime('UTC'),
  rides      AggregateFunction(count),
  riders     AggregateFunction(uniq, UInt32)
)
ENGINE = AggregatingMergeTree
ORDER BY (station_id, hour)
SETTINGS non_replicated_deduplication_window = 100, min_parts_to_merge_at_once = 1000;
CREATE MATERIALIZED VIEW rides_mv TO rides_by_hour AS
SELECT station_id, toStartOfHour(event_time) AS hour,
       countState() AS rides, uniqState(rider_id) AS riders
FROM ride_events
GROUP BY station_id, hour;

-- step: parts
SELECT name, rows, marks, toString(min_time), toString(max_time), bytes_on_disk
FROM system.parts
WHERE table = 'ride_events' AND active
ORDER BY min_block_number;

-- step: marks
SELECT _part, _part_granule_offset, count(), min((station_id, toUnixTimestamp(event_time)))
FROM ride_events
GROUP BY _part, _part_granule_offset
ORDER BY _part, _part_granule_offset;

-- step: last_rows
SELECT _part, max((station_id, toUnixTimestamp(event_time)))
FROM ride_events
GROUP BY _part
ORDER BY _part;

-- step: kept
SELECT part_name, countIf(event_time != 0) > 0
FROM mergeTreeIndex(currentDatabase(), 'ride_events')
GROUP BY part_name
ORDER BY part_name;

-- step: station_hour
SELECT count() FROM ride_events
WHERE station_id = 12
  AND event_time >= '2026-12-10 17:00:00' AND event_time < '2026-12-10 18:00:00';

-- step: station_week
SELECT count() FROM ride_events WHERE station_id = 12;

-- step: hour_all
SELECT count() FROM ride_events
WHERE event_time >= '2026-12-10 17:00:00' AND event_time < '2026-12-10 18:00:00';

-- step: rider
SELECT count() FROM ride_events WHERE rider_id = 4242;

-- step: merge
OPTIMIZE TABLE ride_events FINAL;
OPTIMIZE TABLE rides_by_hour FINAL;

-- step: keep_time
-- Keep event_time in memory whatever share of marks the station changes at, then reload the index.
ALTER TABLE ride_events MODIFY SETTING primary_key_ratio_of_unique_prefix_values_to_skip_suffix_columns = 1;
SYSTEM UNLOAD PRIMARY KEY ride_events;

-- step: reset_time
ALTER TABLE ride_events RESET SETTING primary_key_ratio_of_unique_prefix_values_to_skip_suffix_columns;
SYSTEM UNLOAD PRIMARY KEY ride_events;

-- step: daily
-- The same rides partitioned by day: a merge then joins parts of one day only.
CREATE TABLE ride_events_daily AS ride_events
ENGINE = MergeTree
PARTITION BY toDate(event_time)
ORDER BY (station_id, event_time)
SETTINGS min_parts_to_merge_at_once = 1000;

-- step: merge_daily
OPTIMIZE TABLE ride_events_daily FINAL;

-- step: projection
ALTER TABLE ride_events ADD PROJECTION by_rider (SELECT * ORDER BY rider_id);
ALTER TABLE ride_events MATERIALIZE PROJECTION by_rider SETTINGS mutations_sync = 2;

-- step: rollup_rows
SELECT station_id, toString(hour), finalizeAggregation(rides), _part
FROM rides_by_hour
WHERE (station_id, hour) IN (
  SELECT station_id, hour FROM rides_by_hour GROUP BY station_id, hour HAVING count() > 1
)
ORDER BY station_id, hour, _part
LIMIT 2;

-- step: rollup_read
SELECT station_id, toString(hour), countMerge(rides) AS rides, uniqMerge(riders) AS riders
FROM rides_by_hour
WHERE station_id = 12 AND hour >= '2026-12-10 17:00:00' AND hour < '2026-12-10 20:00:00'
GROUP BY station_id, hour
ORDER BY hour;

-- step: riders_week
SELECT uniqMerge(riders) AS merged_states,
       (SELECT sum(r) FROM (SELECT uniqMerge(riders) AS r FROM rides_by_hour
                            WHERE station_id = 12 GROUP BY hour)) AS summed_hours,
       (SELECT count(DISTINCT rider_id) FROM ride_events WHERE station_id = 12) AS exact
FROM rides_by_hour
WHERE station_id = 12;

-- step: status
CREATE TABLE ride_status (
  ride_id    UInt64,
  station_id UInt16,
  status     LowCardinality(String),
  updated_at DateTime('UTC')
)
ENGINE = ReplacingMergeTree(updated_at)
ORDER BY (station_id, ride_id)
SETTINGS min_parts_to_merge_at_once = 1000;
INSERT INTO ride_status SETTINGS async_insert = 0
SELECT ride_id, station_id, 'started', event_time
FROM ride_events WHERE toDate(event_time) = '2026-12-10';
INSERT INTO ride_status SETTINGS async_insert = 0
SELECT ride_id, station_id, 'ended', event_time + 600 + ride_id % 1800
FROM ride_events WHERE toDate(event_time) = '2026-12-10' AND ride_id % 50 != 0;

-- step: open_rides
SELECT status, count() FROM ride_status GROUP BY status ORDER BY status;

-- step: open_rides_final
SELECT status, count() FROM ride_status FINAL GROUP BY status ORDER BY status;

-- step: open_station
SELECT count() FROM ride_status FINAL WHERE station_id = 12 AND status = 'started';

-- step: status_by_id
-- The same rows sorted by ride_id alone, to compare what a station filter reads.
CREATE TABLE ride_status_by_id AS ride_status
ENGINE = ReplacingMergeTree(updated_at)
ORDER BY ride_id
SETTINGS min_parts_to_merge_at_once = 1000;
INSERT INTO ride_status_by_id SETTINGS async_insert = 0
SELECT * FROM ride_status WHERE status = 'started';
INSERT INTO ride_status_by_id SETTINGS async_insert = 0
SELECT * FROM ride_status WHERE status = 'ended';

-- step: shards
-- Two shards on one server (cluster a8_two_shards in shards.xml, one database each). Spread: starts written to
-- shard 1 and ends to shard 2. Keyed: both written through a Distributed table sharded by ride_id.
CREATE DATABASE shard_1;
CREATE DATABASE shard_2;
CREATE TABLE shard_1.status_spread AS ride_status;
CREATE TABLE shard_2.status_spread AS ride_status;
CREATE TABLE shard_1.status_keyed AS ride_status;
CREATE TABLE shard_2.status_keyed AS ride_status;
CREATE TABLE status_spread AS ride_status ENGINE = Distributed(a8_two_shards, '', status_spread);
CREATE TABLE status_keyed AS ride_status ENGINE = Distributed(a8_two_shards, '', status_keyed, ride_id);
INSERT INTO shard_1.status_spread SETTINGS async_insert = 0
SELECT * FROM ride_status WHERE status = 'started';
INSERT INTO shard_2.status_spread SETTINGS async_insert = 0
SELECT * FROM ride_status WHERE status = 'ended';
INSERT INTO status_keyed SETTINGS async_insert = 0, distributed_foreground_insert = 1
SELECT * FROM ride_status WHERE status = 'started';
INSERT INTO status_keyed SETTINGS async_insert = 0, distributed_foreground_insert = 1
SELECT * FROM ride_status WHERE status = 'ended';

-- step: merge_status
OPTIMIZE TABLE ride_status FINAL;

-- step: small_inserts
CREATE TABLE ride_events_small (
  station_id UInt16,
  event_time DateTime('UTC'),
  ride_id    UInt64
)
ENGINE = MergeTree
ORDER BY (station_id, event_time)
SETTINGS parts_to_delay_insert = 10, parts_to_throw_insert = 20, min_parts_to_merge_at_once = 1000;

-- step: one_batch
CREATE TABLE ride_events_batched AS ride_events_small;
CREATE TABLE ride_events_async AS ride_events_small;
CREATE TABLE ride_events_sync AS ride_events_small;
-- The default part limits here: 30 inserts in turn must not reach the small table's 20.
CREATE TABLE ride_events_serial AS ride_events_small
ENGINE = MergeTree ORDER BY (station_id, event_time) SETTINGS min_parts_to_merge_at_once = 1000;

-- step: retry
-- retry_window feeds two rollups by views: one keeps no deduplication window, one keeps its own.
CREATE TABLE retry_plain (ride_id UInt64) ENGINE = MergeTree ORDER BY ride_id;
CREATE TABLE retry_window (ride_id UInt64) ENGINE = MergeTree ORDER BY ride_id
SETTINGS non_replicated_deduplication_window = 100;
CREATE TABLE retry_rollup_plain (rides AggregateFunction(count)) ENGINE = AggregatingMergeTree ORDER BY tuple();
CREATE TABLE retry_rollup_window (rides AggregateFunction(count)) ENGINE = AggregatingMergeTree ORDER BY tuple()
SETTINGS non_replicated_deduplication_window = 100;
CREATE MATERIALIZED VIEW retry_mv_plain TO retry_rollup_plain AS SELECT countState() AS rides FROM retry_window;
CREATE MATERIALIZED VIEW retry_mv_window TO retry_rollup_window AS SELECT countState() AS rides FROM retry_window;
