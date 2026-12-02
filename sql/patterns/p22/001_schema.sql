-- P22 anonymize or pseudonymize (PostgreSQL 16). Fixed input of content/claims/p22.md; keys are
-- passed in by the driver, as a loader would read them from a secret store.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA p22;

CREATE TABLE p22.raw_trips (
    trip_id text PRIMARY KEY,
    batch text NOT NULL,
    email text NOT NULL,
    zone text NOT NULL,
    birth_year int NOT NULL
);

-- day1: 23 riders of zone z1, one trip each: 12 aged 20-29, 9 aged 30-39, 2 aged 40-49 (in 2026).
INSERT INTO p22.raw_trips (trip_id, batch, email, zone, birth_year)
SELECT
    't' || lpad(n::text, 2, '0'),
    'day1',
    CASE
        WHEN n = 1 THEN 'asha@example.com'
        ELSE 'rider' || lpad(n::text, 2, '0') || '@example.com'
    END,
    'z1',
    CASE WHEN n <= 12 THEN 2000 WHEN n <= 21 THEN 1990 ELSE 1981 END
FROM generate_series(1, 23) AS n;

INSERT INTO p22.raw_trips (trip_id, batch, email, zone, birth_year)
VALUES
('a-late', 'late', 'asha@example.com', 'z1', 2000),
('b-late', 'late', 'rider02@example.com', 'z1', 2000),
('c-late', 'one_late', 'rider03@example.com', 'z1', 2000);

-- z2: 2 riders with 5 trips each in one cell.
INSERT INTO p22.raw_trips (trip_id, batch, email, zone, birth_year)
SELECT
    'z2-' || n,
    'z2',
    'z2rider' || (n % 2) || '@example.com',
    'z2',
    2000
FROM generate_series(1, 10) AS n;

-- z3: 3 riders, one trip before the loaders switch keys and one after.
INSERT INTO p22.raw_trips (trip_id, batch, email, zone, birth_year)
SELECT
    batch || '-' || n,
    batch,
    'z3rider' || n || '@example.com',
    'z3',
    2000
FROM generate_series(1, 3) AS n CROSS JOIN unnest(ARRAY['z3_old', 'z3_new']) AS batch;

-- 1,000 candidate emails an outsider might try: the 23 riders and 977 others.
CREATE TABLE p22.candidates AS
SELECT email FROM p22.raw_trips WHERE batch = 'day1'
UNION ALL
SELECT 'nobody' || n || '@example.com' FROM generate_series(1, 977) AS n;

CREATE FUNCTION p22.token_v1(email text, key text) RETURNS bytea LANGUAGE sql AS $$
    SELECT hmac(convert_to(lower(btrim(email)), 'UTF8'), convert_to(key, 'UTF8'), 'sha256')
$$;

-- The key change: the old token is the data, no raw email is needed.
CREATE FUNCTION p22.rekey(token bytea, key text) RETURNS bytea LANGUAGE sql AS $$
    SELECT hmac(token, convert_to(key, 'UTF8'), 'sha256')
$$;

CREATE TABLE p22.trips (
    trip_id text PRIMARY KEY,
    token bytea NOT NULL,
    key_version int NOT NULL,
    zone text NOT NULL,
    birth_year int NOT NULL
);

CREATE TABLE p22.block_list (
    token bytea PRIMARY KEY,
    key_version int NOT NULL
);

CREATE TABLE p22.token_map (
    email text PRIMARY KEY,
    token uuid NOT NULL DEFAULT gen_random_uuid()
);

CREATE VIEW p22.bands AS
SELECT
    token,
    zone,
    (2026 - birth_year) / 10 * 10 || '-' || ((2026 - birth_year) / 10 * 10 + 9) AS ten_years,
    CASE WHEN 2026 - birth_year < 30 THEN '20-29' ELSE '30-49' END AS wide
FROM p22.trips;
