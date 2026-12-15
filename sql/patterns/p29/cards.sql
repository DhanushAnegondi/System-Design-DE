-- step: schema
CREATE TABLE batches (
    batch_id text PRIMARY KEY,
    ride_day date NOT NULL,
    version int NOT NULL, -- numbered by the source only
    status text NOT NULL CHECK (status IN ('staged', 'held', 'published', 'replaced')),
    staged_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (ride_day, version)
);
CREATE TABLE rides_stage (
    batch_id text NOT NULL REFERENCES batches,
    row_num int NOT NULL,
    ride_id text,
    ride_day date,
    zone text,
    fare numeric(10, 2),
    PRIMARY KEY (batch_id, row_num)
);
CREATE TABLE rides (
    ride_id text PRIMARY KEY,
    ride_day date NOT NULL,
    zone text,
    fare numeric(10, 2) NOT NULL CHECK (fare >= 0 AND fare <> 'NaN'),
    batch_id text NOT NULL REFERENCES batches
);
CREATE TABLE profiles (
    batch_id text PRIMARY KEY REFERENCES batches,
    row_count int NOT NULL,
    zone_missing int NOT NULL,
    fare_missing int NOT NULL,
    id_problems int NOT NULL,
    other_day int NOT NULL,
    fare_middle double precision,
    usual_days int NOT NULL,
    usual_rows double precision,
    usual_fare double precision,
    failed text[] NOT NULL
);
CREATE TABLE overrides (
    batch_id text NOT NULL REFERENCES batches,
    rule text NOT NULL,
    who text NOT NULL,
    reason text NOT NULL,
    PRIMARY KEY (batch_id, rule)
);
CREATE TABLE ride_calendar (ride_day date PRIMARY KEY, due_at timestamptz NOT NULL);

-- step: stage_function
CREATE FUNCTION stage_batch(p_batch text, p_day date, p_version int, p_rows jsonb)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(1, p_day - DATE '2000-01-01'); -- stage: the day's lock
    INSERT INTO batches (batch_id, ride_day, version, status)
    VALUES (p_batch, p_day, p_version, 'staged');
    INSERT INTO rides_stage (batch_id, row_num, ride_id, ride_day, zone, fare)
    SELECT p_batch, r.row_num, r.ride_id, r.ride_day, r.zone, r.fare
    FROM jsonb_to_recordset(p_rows)
        AS r (row_num int, ride_id text, ride_day date, zone text, fare numeric(10, 2));
    RETURN 'staged';
END
$$;

-- step: publish_function
CREATE FUNCTION publish_batch(p_batch text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    b batches%ROWTYPE;
    p profiles%ROWTYPE;
BEGIN
    SELECT * INTO STRICT b FROM batches WHERE batch_id = p_batch;
    PERFORM pg_advisory_xact_lock(1, b.ride_day - DATE '2000-01-01'); -- publish: the day's lock
    -- read the status again: it may have changed while we waited
    SELECT * INTO STRICT b FROM batches WHERE batch_id = p_batch;
    IF b.status IN ('published', 'replaced') THEN
        RETURN 'duplicate';
    END IF;
    IF EXISTS (SELECT 1 FROM batches WHERE ride_day = b.ride_day AND version > b.version) THEN
        RETURN 'stale';
    END IF;

    SELECT count(*),
           count(*) FILTER (WHERE zone IS NULL),
           count(*) FILTER (WHERE fare IS NULL OR fare = 'NaN' OR fare < 0),
           count(*) - count(DISTINCT ride_id),
           count(*) FILTER (WHERE ride_day IS DISTINCT FROM b.ride_day),
           percentile_cont(0.5) WITHIN GROUP (ORDER BY fare)
    INTO p.row_count, p.zone_missing, p.fare_missing, p.id_problems, p.other_day, p.fare_middle
    FROM rides_stage WHERE batch_id = p_batch;

    -- the baseline: the last 7 earlier days that are published and not empty
    SELECT count(*),
           percentile_cont(0.5) WITHIN GROUP (ORDER BY row_count),
           percentile_cont(0.5) WITHIN GROUP (ORDER BY fare_middle)
    INTO p.usual_days, p.usual_rows, p.usual_fare
    FROM (
        SELECT pr.row_count, pr.fare_middle
        FROM batches h JOIN profiles pr USING (batch_id)
        WHERE h.status = 'published' AND h.ride_day < b.ride_day AND pr.row_count > 0
        ORDER BY h.ride_day DESC
        LIMIT 7
    ) AS history;

    p.failed := array_remove(ARRAY[
        CASE WHEN p.id_problems > 0 THEN 'ids' END,
        CASE WHEN p.other_day > 0 THEN 'other_day' END,
        CASE WHEN p.fare_missing > 0 THEN 'fare_missing' END,
        CASE WHEN p.row_count = 0 THEN 'no_rows' END,
        CASE WHEN p.zone_missing * 20 > p.row_count THEN 'zones' END,
        CASE WHEN p.usual_days >= 3
              AND (p.row_count * 10 < p.usual_rows * 7 OR p.row_count * 2 > p.usual_rows * 3)
             THEN 'rows' END,
        CASE WHEN p.usual_days >= 3 AND p.row_count > 0
              AND (p.fare_middle < p.usual_fare * 0.5 OR p.fare_middle > p.usual_fare * 2)
             THEN 'fare' END
    ], NULL);

    INSERT INTO profiles
    VALUES (p_batch, p.row_count, p.zone_missing, p.fare_missing, p.id_problems, p.other_day,
            p.fare_middle, p.usual_days, p.usual_rows, p.usual_fare, p.failed)
    ON CONFLICT (batch_id) DO UPDATE SET
        row_count = excluded.row_count, zone_missing = excluded.zone_missing,
        fare_missing = excluded.fare_missing, id_problems = excluded.id_problems,
        other_day = excluded.other_day, fare_middle = excluded.fare_middle,
        usual_days = excluded.usual_days, usual_rows = excluded.usual_rows,
        usual_fare = excluded.usual_fare, failed = excluded.failed;

    IF EXISTS (
        SELECT 1 FROM unnest(p.failed) AS f (rule)
        WHERE f.rule IN ('ids', 'other_day', 'fare_missing') -- never overridable
           OR NOT EXISTS (
               SELECT 1 FROM overrides o WHERE o.batch_id = p_batch AND o.rule = f.rule)
    ) THEN
        UPDATE batches SET status = 'held' WHERE batch_id = p_batch;
        RETURN 'held';
    END IF;

    DELETE FROM rides WHERE ride_day = b.ride_day;
    INSERT INTO rides (ride_id, ride_day, zone, fare, batch_id)
    SELECT ride_id, ride_day, zone, fare, batch_id FROM rides_stage WHERE batch_id = p_batch;
    UPDATE batches SET status = 'replaced' WHERE ride_day = b.ride_day AND status = 'published';
    UPDATE batches SET status = 'published' WHERE batch_id = p_batch;
    RETURN 'published';
END
$$;

-- step: call_publish
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT publish_batch('d8-cents');
COMMIT;

-- step: override
INSERT INTO overrides (batch_id, rule, who, reason)
VALUES ('d8-cents', 'fare', 'on-call', 'checked with the source')
ON CONFLICT (batch_id, rule) DO NOTHING;

-- step: offline_profiles
SELECT b.batch_id, b.ride_day, count(r.ride_id) AS row_count,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY r.fare) AS fare_middle
FROM batches b LEFT JOIN rides r ON r.batch_id = b.batch_id
WHERE b.status = 'published'
GROUP BY b.batch_id, b.ride_day
ORDER BY b.ride_day;

-- step: alert_waiting
SELECT b.ride_day, b.batch_id, b.status
FROM batches b
WHERE b.status IN ('staged', 'held')
  AND b.staged_at <= TIMESTAMPTZ '2026-03-09 09:00+00' - INTERVAL '2 hours'
  AND b.version = (SELECT max(version) FROM batches v WHERE v.ride_day = b.ride_day)
ORDER BY b.ride_day;

-- step: alert_not_published
SELECT c.ride_day,
       coalesce((SELECT b.status FROM batches b WHERE b.ride_day = c.ride_day
                 ORDER BY b.version DESC LIMIT 1), 'no delivery') AS latest_delivery
FROM ride_calendar c
WHERE c.due_at <= TIMESTAMPTZ '2026-03-09 09:00+00'
  AND NOT EXISTS (
      SELECT 1 FROM batches p WHERE p.ride_day = c.ride_day AND p.status = 'published')
ORDER BY c.ride_day;

-- step: alert_row_count
SELECT b.batch_id, p.row_count AS published_rows, count(r.ride_id) AS rows_now
FROM batches b
JOIN profiles p USING (batch_id)
LEFT JOIN rides r USING (batch_id)
WHERE b.status = 'published'
GROUP BY b.batch_id, p.row_count
HAVING count(r.ride_id) <> p.row_count
ORDER BY b.batch_id;

-- step: engine_statistics
ANALYZE rides;
SELECT null_frac FROM pg_stats
WHERE schemaname = 'public' AND tablename = 'rides' AND attname = 'zone';
