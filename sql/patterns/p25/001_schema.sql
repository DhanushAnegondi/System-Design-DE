-- P25 fixture: 300 rides, 3 days of 100, riders r001 to r050 with 6 rides each (2 a day).
-- rides is the page's table (range by day); ride_route is its vertical split half.
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;

CREATE VIEW seed AS
SELECT 'x' || lpad(g::text, 3, '0') AS ride_id,
       DATE '2026-03-01' + g / 100 AS ride_day,
       'r' || lpad((g % 50 + 1)::text, 3, '0') AS rider_id,
       (5 + g % 20)::numeric(8, 2) AS fare,
       (SELECT string_agg(md5(g || ':' || i), '') FROM generate_series(1, 47) AS i) AS route
FROM generate_series(0, 299) AS g;

CREATE TABLE rides (
    ride_id text, ride_day date, rider_id text, fare numeric(8, 2),
    PRIMARY KEY (ride_id, ride_day)
) PARTITION BY RANGE (ride_day);
CREATE TABLE rides_20260301 PARTITION OF rides FOR VALUES FROM ('2026-03-01') TO ('2026-03-02');
CREATE TABLE rides_20260302 PARTITION OF rides FOR VALUES FROM ('2026-03-02') TO ('2026-03-03');
CREATE TABLE rides_20260303 PARTITION OF rides FOR VALUES FROM ('2026-03-03') TO ('2026-03-04');
CREATE TABLE ride_route (ride_id text, ride_day date, route text, PRIMARY KEY (ride_id, ride_day));

-- One row per ride id ever accepted. Kept after deletes and drops, so an old file writes nothing.
CREATE TABLE ride_keys (ride_id text PRIMARY KEY, ride_day date NOT NULL, row_hash text NOT NULL);
-- Staged input. The rows of a batch_id never change once staged.
CREATE TABLE ride_in (
    batch_id text, ride_id text, ride_day date, rider_id text, fare numeric(8, 2), route text
);
-- Readiness record: the exact batch that is a day's complete input. No row means not complete.
CREATE TABLE day_input (ride_day date PRIMARY KEY, version int NOT NULL, batch_id text NOT NULL);
-- What a replace applied. A day with a row here is closed to ordinary loads.
CREATE TABLE day_applied (ride_day date PRIMARY KEY, version int NOT NULL, input_hash text NOT NULL);
-- Retention cutoff, one row: an earlier day takes no new write. Moved forward only, under the day locks.
CREATE TABLE retention (keep_from date NOT NULL);
INSERT INTO retention VALUES ('2026-03-01');

CREATE TABLE ride_wide (ride_id text, ride_day date, fare numeric(8, 2), route text);
CREATE TABLE ride_core (ride_id text, ride_day date, fare numeric(8, 2));

CREATE FUNCTION ride_hash(date, text, numeric, text) RETURNS text
    LANGUAGE sql STABLE AS $$ SELECT md5(row($1, $2, $3, $4)::text) $$;

CREATE FUNCTION is_day_partition(d date) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (
        SELECT 1 FROM pg_inherits AS i JOIN pg_class AS c ON c.oid = i.inhrelid
        WHERE c.oid = to_regclass('rides_' || to_char(d, 'YYYYMMDD'))
          AND i.inhparent = 'rides'::regclass AND NOT i.inhdetachpending
          AND pg_get_expr(c.relpartbound, c.oid)
              = format('FOR VALUES FROM (%L) TO (%L)', d::text, (d + 1)::text)
    )
$$;

-- Maintenance job: today and 7 days ahead, taken from the calendar.
CREATE FUNCTION make_days(today date) RETURNS int LANGUAGE plpgsql
SET lock_timeout = '2s' AS $$
DECLARE d date; name text; made int := 0;
BEGIN
    PERFORM pg_advisory_xact_lock(2501);
    FOR d IN SELECT g::date FROM generate_series(today, today + 7, interval '1 day') AS g LOOP
        name := 'rides_' || to_char(d, 'YYYYMMDD');
        IF to_regclass(name) IS NULL THEN
            EXECUTE format('CREATE TABLE %I PARTITION OF rides FOR VALUES FROM (%L) TO (%L)',
                           name, d::text, (d + 1)::text);
            made := made + 1;
        ELSIF NOT is_day_partition(d) THEN
            RAISE EXCEPTION '% exists but is not the partition for %', name, d;
        END IF;
    END LOOP;
    RETURN made;
END $$;

-- Replace one named day from the input recorded complete for it.
CREATE FUNCTION replace_day(d date) RETURNS text LANGUAGE plpgsql AS $$
DECLARE ready day_input%ROWTYPE; done day_applied%ROWTYPE; hashed text;
BEGIN
    PERFORM pg_advisory_xact_lock(2500, d - DATE '2026-01-01');
    IF EXISTS (SELECT 1 FROM retention WHERE keep_from > d) THEN RETURN 'retired'; END IF;
    SELECT * INTO ready FROM day_input WHERE ride_day = d;
    IF NOT FOUND THEN RETURN 'no input'; END IF;
    SELECT md5(coalesce(string_agg(x, ',' ORDER BY x), '')) INTO hashed FROM (
        SELECT DISTINCT ride_id || ride_hash(ride_day, rider_id, fare, route) AS x
        FROM ride_in WHERE batch_id = ready.batch_id) AS input;
    SELECT * INTO done FROM day_applied WHERE ride_day = d;
    IF FOUND AND ready.version < done.version THEN RETURN 'older'; END IF;
    IF FOUND AND ready.version = done.version THEN
        RETURN CASE WHEN hashed = done.input_hash THEN 'same' ELSE 'held' END;
    END IF;
    IF EXISTS (SELECT 1 FROM ride_in WHERE batch_id = ready.batch_id AND ride_day <> d)
       OR EXISTS (SELECT 1 FROM ride_in WHERE batch_id = ready.batch_id GROUP BY ride_id
                  HAVING count(DISTINCT ride_hash(ride_day, rider_id, fare, route)) > 1) THEN
        RAISE EXCEPTION 'batch % has another day or two rows for one id', ready.batch_id;
    END IF;
    INSERT INTO ride_keys
    SELECT DISTINCT ride_id, ride_day, ride_hash(ride_day, rider_id, fare, route)
    FROM ride_in WHERE batch_id = ready.batch_id ORDER BY 1
    ON CONFLICT (ride_id) DO UPDATE SET row_hash = excluded.row_hash;
    IF EXISTS (SELECT 1 FROM ride_in AS i JOIN ride_keys AS k ON k.ride_id = i.ride_id
               WHERE i.batch_id = ready.batch_id AND k.ride_day <> d) THEN
        RAISE EXCEPTION 'a ride id of batch % is stored under another day', ready.batch_id;
    END IF;
    DELETE FROM ride_route WHERE ride_day = d;
    DELETE FROM rides WHERE ride_day = d;
    INSERT INTO rides SELECT DISTINCT ride_id, ride_day, rider_id, fare
        FROM ride_in WHERE batch_id = ready.batch_id;
    INSERT INTO ride_route SELECT DISTINCT ride_id, ride_day, route
        FROM ride_in WHERE batch_id = ready.batch_id;
    INSERT INTO day_applied VALUES (d, ready.version, hashed)
    ON CONFLICT (ride_day) DO UPDATE SET version = excluded.version, input_hash = excluded.input_hash;
    RETURN 'replaced';
END $$;
