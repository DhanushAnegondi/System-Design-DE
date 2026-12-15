-- step: schema
CREATE TABLE stations (station_id text PRIMARY KEY);
CREATE TABLE events (
    event_id text PRIMARY KEY,
    station_id text NOT NULL REFERENCES stations,
    event_time timestamptz NOT NULL,
    arrived_at timestamptz NOT NULL DEFAULT now() -- start of the loader's transaction
);
CREATE INDEX ON events (event_time);
CREATE TABLE days (
    day date PRIMARY KEY,
    event_count int NOT NULL,
    revision int NOT NULL,
    closed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE day_events (event_id text PRIMARY KEY, day date NOT NULL REFERENCES days);
CREATE TABLE holds (
    day date PRIMARY KEY,
    event_count int NOT NULL,
    usual double precision,
    noticed_at timestamptz NOT NULL DEFAULT now() -- when this hold began
);
CREATE TABLE accepts (
    day date PRIMARY KEY,
    lowest int NOT NULL,
    highest int NOT NULL,
    who text NOT NULL,
    reason text NOT NULL
);
CREATE TABLE expected_days (day date PRIMARY KEY, due_at timestamptz NOT NULL);

-- step: close_function
CREATE FUNCTION close_day(p_day date) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    ids text[];
    n int;
    past int;
    median double precision;
    a accepts%ROWTYPE;
    passes boolean;
BEGIN
    PERFORM pg_advisory_xact_lock(2, p_day - DATE '2000-01-01'); -- close: the day's lock
    IF EXISTS (SELECT 1 FROM days WHERE day = p_day) THEN
        RETURN 'already closed';
    END IF;
    IF now() < (p_day + 1)::timestamp AT TIME ZONE 'UTC' THEN
        RETURN 'too early'; -- the day has not ended
    END IF;
    -- one statement: the set that is judged is the set that is counted and published
    SELECT coalesce(array_agg(event_id), '{}') INTO ids FROM events
    WHERE event_time >= p_day::timestamp AT TIME ZONE 'UTC'
      AND event_time < (p_day + 1)::timestamp AT TIME ZONE 'UTC';
    n := cardinality(ids);
    SELECT count(*), percentile_cont(0.5) WITHIN GROUP (ORDER BY event_count)
    INTO past, median
    FROM days WHERE day IN (p_day - 7, p_day - 14, p_day - 21, p_day - 28);
    SELECT * INTO a FROM accepts WHERE day = p_day;

    passes := n > 0 AND (
        (a.day IS NOT NULL AND n BETWEEN a.lowest AND a.highest)
        OR past < 3
        OR (n * 10 >= median * 7 AND n * 2 <= median * 3));
    IF NOT passes THEN
        INSERT INTO holds (day, event_count, usual) VALUES (p_day, n, median)
        ON CONFLICT (day) DO UPDATE
            SET event_count = excluded.event_count, usual = excluded.usual;
        RETURN 'held'; -- returning, not raising, keeps the hold row
    END IF;

    INSERT INTO days (day, event_count, revision) VALUES (p_day, n, 1);
    INSERT INTO day_events (event_id, day) SELECT unnest(ids), p_day;
    DELETE FROM holds WHERE day = p_day;
    RETURN 'closed';
END
$$;

-- step: restate_function
CREATE FUNCTION restate_day(p_day date) RETURNS int LANGUAGE plpgsql AS $$
DECLARE
    added int;
BEGIN
    PERFORM pg_advisory_xact_lock(2, p_day - DATE '2000-01-01'); -- restate: the day's lock
    IF NOT EXISTS (SELECT 1 FROM days WHERE day = p_day) THEN
        RAISE EXCEPTION 'day % is not closed', p_day;
    END IF;
    WITH new_ids AS (
        INSERT INTO day_events (event_id, day)
        SELECT event_id, p_day FROM events
        WHERE event_time >= p_day::timestamp AT TIME ZONE 'UTC'
          AND event_time < (p_day + 1)::timestamp AT TIME ZONE 'UTC'
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id
    )
    SELECT count(*) INTO added FROM new_ids;
    IF added > 0 THEN
        UPDATE days SET event_count = event_count + added, revision = revision + 1
        WHERE day = p_day;
    END IF;
    RETURN added;
END
$$;

-- step: drop_function
-- Pause and drain the loaders and correct the sender first: nothing here stops a redelivery.
CREATE FUNCTION drop_event(p_day date, p_event text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(2, p_day - DATE '2000-01-01'); -- drop: the day's lock
    IF EXISTS (SELECT 1 FROM days WHERE day = p_day) THEN
        RETURN 'refused: day closed';
    END IF;
    DELETE FROM events WHERE event_id = p_event
      AND event_time >= p_day::timestamp AT TIME ZONE 'UTC'
      AND event_time < (p_day + 1)::timestamp AT TIME ZONE 'UTC';
    IF FOUND THEN
        RETURN 'removed';
    END IF;
    RETURN 'absent';
END
$$;

-- step: call_close
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT close_day('2026-11-24');
COMMIT;

-- step: accept
INSERT INTO accepts (day, lowest, highest, who, reason)
VALUES ('2026-11-24', 20, 60, 'on-call', 'two docks closed for works')
ON CONFLICT (day) DO UPDATE
    SET lowest = excluded.lowest, highest = excluded.highest,
        who = excluded.who, reason = excluded.reason;

-- step: station_shape
WITH per_station AS (
    SELECT s.station_id, count(e.event_id) AS n
    FROM stations s
    LEFT JOIN events e ON e.station_id = s.station_id
        AND e.event_time >= TIMESTAMPTZ '2026-11-24 00:00+00'
        AND e.event_time < TIMESTAMPTZ '2026-11-25 00:00+00'
    GROUP BY s.station_id
), overall AS (
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY n) AS median, sum(n) AS total
    FROM per_station
)
SELECT station_id, n,
       n / nullif(median, 0) AS times_median,
       round(n / nullif(total, 0), 2) AS share,
       n = 0 AS no_events,
       nullif(median, 0) IS NULL AS no_ratio,
       coalesce(n / nullif(median, 0) > 3, false) AS above_3_times,
       coalesce(n / nullif(median, 0) < 1.0 / 3, false) AS below_a_third
FROM per_station CROSS JOIN overall
ORDER BY station_id;

-- step: late_events
SELECT e.station_id, count(*) AS late
FROM events e
JOIN days d ON d.day = (e.event_time AT TIME ZONE 'UTC')::date
LEFT JOIN day_events p ON p.event_id = e.event_id
WHERE p.event_id IS NULL
GROUP BY e.station_id
ORDER BY e.station_id;

-- step: late_ids
SELECT e.event_id, e.station_id
FROM events e
WHERE e.event_time >= TIMESTAMPTZ '2026-11-23 00:00+00'
  AND e.event_time < TIMESTAMPTZ '2026-11-24 00:00+00'
  AND EXISTS (SELECT 1 FROM days WHERE day = DATE '2026-11-23')
  AND NOT EXISTS (SELECT 1 FROM day_events p WHERE p.event_id = e.event_id)
ORDER BY e.event_id;

-- step: arrival_shortcut
SELECT e.station_id, count(*) AS late
FROM events e
JOIN days d ON d.day = (e.event_time AT TIME ZONE 'UTC')::date
WHERE e.arrived_at > d.closed_at
GROUP BY e.station_id
ORDER BY e.station_id;

-- step: restate
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT restate_day('2026-11-23');
COMMIT;

-- step: days_not_closed
SELECT x.day
FROM expected_days x
WHERE x.due_at <= TIMESTAMPTZ '2026-11-28 07:00+00'
  AND NOT EXISTS (SELECT 1 FROM days d WHERE d.day = x.day)
  AND NOT EXISTS (SELECT 1 FROM holds h WHERE h.day = x.day)
ORDER BY x.day;
