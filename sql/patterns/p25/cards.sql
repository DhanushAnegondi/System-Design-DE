-- step: layouts
CREATE TABLE ride_r (ride_id text, ride_day date, rider_id text, fare numeric(8, 2), route text)
    PARTITION BY RANGE (ride_day);
CREATE TABLE ride_r_20260301 PARTITION OF ride_r FOR VALUES FROM ('2026-03-01') TO ('2026-03-02');
CREATE TABLE ride_r_20260302 PARTITION OF ride_r FOR VALUES FROM ('2026-03-02') TO ('2026-03-03');
CREATE TABLE ride_r_20260303 PARTITION OF ride_r FOR VALUES FROM ('2026-03-03') TO ('2026-03-04');

CREATE TABLE ride_h (ride_id text, ride_day date, rider_id text, fare numeric(8, 2), route text)
    PARTITION BY HASH (rider_id);
CREATE TABLE ride_h_0 PARTITION OF ride_h FOR VALUES WITH (MODULUS 4, REMAINDER 0);
CREATE TABLE ride_h_1 PARTITION OF ride_h FOR VALUES WITH (MODULUS 4, REMAINDER 1);
CREATE TABLE ride_h_2 PARTITION OF ride_h FOR VALUES WITH (MODULUS 4, REMAINDER 2);
CREATE TABLE ride_h_3 PARTITION OF ride_h FOR VALUES WITH (MODULUS 4, REMAINDER 3);

CREATE TABLE ride_rh (ride_id text, ride_day date, rider_id text, fare numeric(8, 2), route text)
    PARTITION BY RANGE (ride_day);
DO $$
DECLARE d date; b int; day_table text;
BEGIN
    FOREACH d IN ARRAY ARRAY['2026-03-01', '2026-03-02', '2026-03-03']::date[] LOOP
        day_table := 'ride_rh_' || to_char(d, 'YYYYMMDD');
        EXECUTE format('CREATE TABLE %I PARTITION OF ride_rh FOR VALUES FROM (%L) TO (%L) '
                       'PARTITION BY HASH (rider_id)', day_table, d, d + 1);
        FOR b IN 0..3 LOOP
            EXECUTE format('CREATE TABLE %I PARTITION OF %I FOR VALUES '
                           'WITH (MODULUS 4, REMAINDER %s)', day_table || '_' || b, day_table, b);
        END LOOP;
    END LOOP;
END $$;

-- step: read_day_and_rider
EXPLAIN (COSTS OFF)
SELECT ride_id, fare FROM ride_rh WHERE ride_day = DATE '2026-03-01' AND rider_id = 'r007';

-- step: rows_per_bucket
SELECT tableoid::regclass::text AS bucket, count(*) FROM ride_h GROUP BY 1 ORDER BY 1;

-- step: duplicates
SELECT ride_id, count(*) FROM rides GROUP BY ride_id HAVING count(*) > 1 ORDER BY ride_id;

-- step: load
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock_shared(2500, ride_day - DATE '2026-01-01')
FROM (SELECT DISTINCT ride_day FROM ride_in WHERE batch_id = 'b1' ORDER BY ride_day) AS days;
CREATE TEMP TABLE new_key (ride_id text);
WITH batch AS (
    SELECT DISTINCT ride_id, ride_day, ride_hash(ride_day, rider_id, fare, route) AS row_hash
    FROM ride_in WHERE batch_id = 'b1'
), one AS (
    SELECT * FROM batch
    WHERE ride_id IN (SELECT ride_id FROM batch GROUP BY ride_id HAVING count(*) = 1)
), added AS (
    INSERT INTO ride_keys (ride_id, ride_day, row_hash)
    SELECT ride_id, ride_day, row_hash FROM one
    WHERE NOT EXISTS (SELECT 1 FROM day_applied AS a WHERE a.ride_day = one.ride_day)
      AND ride_day >= (SELECT keep_from FROM retention)
    ORDER BY ride_id
    ON CONFLICT (ride_id) DO NOTHING
    RETURNING ride_id
)
INSERT INTO new_key SELECT ride_id FROM added;
INSERT INTO rides (ride_id, ride_day, rider_id, fare)
SELECT o.ride_id, o.ride_day, o.rider_id, o.fare
FROM (SELECT DISTINCT * FROM ride_in WHERE batch_id = 'b1') AS o
JOIN new_key AS n ON n.ride_id = o.ride_id;
INSERT INTO ride_route (ride_id, ride_day, route)
SELECT o.ride_id, o.ride_day, o.route
FROM (SELECT DISTINCT * FROM ride_in WHERE batch_id = 'b1') AS o
JOIN new_key AS n ON n.ride_id = o.ride_id;
SELECT DISTINCT i.ride_id AS held
FROM ride_in AS i LEFT JOIN ride_keys AS k ON k.ride_id = i.ride_id
WHERE i.batch_id = 'b1'
  AND (k.ride_id IS NULL OR k.ride_day <> i.ride_day
       OR k.row_hash <> ride_hash(i.ride_day, i.rider_id, i.fare, i.route))
ORDER BY 1;
DROP TABLE new_key;
COMMIT;

-- step: correct
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(2500, d - DATE '2026-01-01')
FROM (SELECT d FROM (VALUES (DATE '2026-03-01'), (DATE '2026-03-02')) AS v (d) ORDER BY d) AS days;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM retention
               WHERE keep_from > LEAST(DATE '2026-03-01', DATE '2026-03-02')) THEN
        RAISE EXCEPTION 'a day of this correction is retired';
    END IF;
    PERFORM 1 FROM ride_keys WHERE ride_id = 'x1' AND ride_day = DATE '2026-03-01' FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'x1 is not stored under 2026-03-01: start again with its days';
    END IF;
    PERFORM 1 FROM rides WHERE ride_id = 'x1' AND ride_day = DATE '2026-03-01';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'x1 was removed from 2026-03-01: hold the correction';
    END IF;
END $$;
DELETE FROM ride_route WHERE ride_id = 'x1' AND ride_day = DATE '2026-03-01';
DELETE FROM rides WHERE ride_id = 'x1' AND ride_day = DATE '2026-03-01';
INSERT INTO rides SELECT ride_id, ride_day, rider_id, fare FROM ride_in WHERE batch_id = 'fix1';
INSERT INTO ride_route SELECT ride_id, ride_day, route FROM ride_in WHERE batch_id = 'fix1';
UPDATE ride_keys AS k
SET ride_day = i.ride_day, row_hash = ride_hash(i.ride_day, i.rider_id, i.fare, i.route)
FROM ride_in AS i WHERE i.batch_id = 'fix1' AND k.ride_id = i.ride_id;
COMMIT;

-- step: overwrite_present_days
DELETE FROM rides
WHERE ride_day IN (SELECT DISTINCT ride_day FROM ride_in WHERE batch_id = 'empty');

-- step: replace
SELECT replace_day(DATE '2026-03-02');

-- step: repair
BEGIN ISOLATION LEVEL READ COMMITTED;
LOCK TABLE rides IN ACCESS EXCLUSIVE MODE;
CREATE TEMP TABLE moved ON COMMIT DROP AS
    SELECT * FROM rides_default WHERE ride_day = DATE '2026-03-04';
DELETE FROM rides_default WHERE ride_day = DATE '2026-03-04';
DO $$
BEGIN
    IF to_regclass('rides_20260304') IS NULL THEN
        CREATE TABLE rides_20260304 PARTITION OF rides
            FOR VALUES FROM ('2026-03-04') TO ('2026-03-05');
    ELSIF NOT is_day_partition(DATE '2026-03-04') THEN
        RAISE EXCEPTION 'rides_20260304 exists but is not the partition for 2026-03-04';
    END IF;
END $$;
INSERT INTO rides SELECT * FROM moved;
COMMIT;

-- step: attach
BEGIN ISOLATION LEVEL READ COMMITTED;
CREATE TABLE rides_20260305 (LIKE rides INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
ALTER TABLE rides ATTACH PARTITION rides_20260305
    FOR VALUES FROM ('2026-03-05') TO ('2026-03-06');
COMMIT;

-- step: close_day
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(2500, d - DATE '2026-01-01')
FROM (
    SELECT g::date AS d
    FROM retention, generate_series(keep_from, DATE '2026-03-01', interval '1 day') AS g
    ORDER BY 1
) AS days;
UPDATE retention SET keep_from = DATE '2026-03-02' WHERE keep_from < DATE '2026-03-02';
COMMIT;

-- step: detach_in_transaction
BEGIN ISOLATION LEVEL READ COMMITTED;
ALTER TABLE rides DETACH PARTITION rides_20260301 CONCURRENTLY;
COMMIT;

-- step: detach_concurrently
ALTER TABLE rides DETACH PARTITION rides_20260301 CONCURRENTLY;

-- step: partition_state
SELECT CASE
    WHEN to_regclass('rides_20260301') IS NULL THEN 'gone'
    WHEN i.inhrelid IS NULL THEN 'detached'
    WHEN i.inhdetachpending THEN 'detach pending'
    ELSE 'attached'
END AS state
FROM (SELECT 1) AS one
LEFT JOIN pg_inherits AS i
    ON i.inhrelid = to_regclass('rides_20260301') AND i.inhparent = 'rides'::regclass;

-- step: detach_finalize
ALTER TABLE rides DETACH PARTITION rides_20260301 FINALIZE;

-- step: drop_routes
DELETE FROM ride_route
WHERE ride_day = DATE '2026-03-01'
  AND NOT EXISTS (
      SELECT 1 FROM pg_inherits
      WHERE inhrelid = to_regclass('rides_20260301') AND inhparent = 'rides'::regclass
  )
  AND NOT EXISTS (SELECT 1 FROM rides WHERE ride_day = DATE '2026-03-01');

-- step: split_read
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT sum(fare) FROM ride_core;
