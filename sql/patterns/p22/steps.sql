-- step: asha
SELECT
    r.email,
    r.zone,
    r.birth_year,
    encode(sha256(convert_to(r.email, 'UTF8')), 'hex') AS plain_sha256,
    encode(p22.token_v1(r.email, %(k1)s), 'hex') AS token
FROM p22.raw_trips AS r
WHERE r.trip_id = 't01';

-- step: hashes
WITH riders AS (
    SELECT email FROM p22.raw_trips WHERE batch = 'day1'
),

plain AS (
    SELECT sha256(convert_to(email, 'UTF8')) AS h FROM p22.candidates
)

SELECT
    (SELECT count(*) FROM riders) AS riders,
    (SELECT count(*) FROM p22.candidates) AS candidates,
    (
        SELECT count(*) FROM riders AS r
        WHERE sha256(convert_to(r.email, 'UTF8')) IN (SELECT h FROM plain)
    ) AS plain_matches,
    (
        SELECT count(*) FROM riders AS r
        WHERE p22.token_v1(r.email, %(k1)s) IN (SELECT h FROM plain)
    ) AS keyed_against_plain,
    (
        SELECT count(*) FROM riders AS r
        WHERE p22.token_v1(r.email, %(k1)s) IN (
            SELECT p22.token_v1(c.email, %(k1)s) FROM p22.candidates AS c
        )
    ) AS keyed_with_key;

-- step: normalize
SELECT
    count(DISTINCT hmac(convert_to(e, 'UTF8'), convert_to(%(k1)s, 'UTF8'), 'sha256'))
        AS raw_tokens,
    count(DISTINCT p22.token_v1(e, %(k1)s)) AS normalized_tokens
FROM unnest(ARRAY['Asha@Example.com ', 'asha@example.com']) AS e;

-- step: map_insert
INSERT INTO p22.token_map (email)
VALUES (lower(btrim(%(email)s)))
ON CONFLICT (email) DO NOTHING
RETURNING token;

-- step: map_read
SELECT token::text FROM p22.token_map WHERE email = lower(btrim(%(email)s));

-- step: map_rows
SELECT count(*) FROM p22.token_map WHERE email = lower(btrim(%(email)s));

-- step: reset
TRUNCATE p22.trips, p22.block_list;

-- step: lock
SELECT pg_advisory_xact_lock(%(lock)s);

-- step: lock_shared
SELECT pg_advisory_xact_lock_shared(%(lock)s);

-- step: load_v1
INSERT INTO p22.trips (trip_id, token, key_version, zone, birth_year)
SELECT
    r.trip_id,
    t.token,
    1,
    r.zone,
    r.birth_year
FROM p22.raw_trips AS r
CROSS JOIN LATERAL (SELECT p22.token_v1(r.email, %(k1)s) AS token) AS t
WHERE
    r.batch = ANY(%(batches)s)
    AND NOT EXISTS (SELECT 1 FROM p22.block_list AS b WHERE b.token = t.token)
ON CONFLICT (trip_id) DO NOTHING;

-- step: load_v2
INSERT INTO p22.trips (trip_id, token, key_version, zone, birth_year)
SELECT
    r.trip_id,
    t.token,
    2,
    r.zone,
    r.birth_year
FROM p22.raw_trips AS r
CROSS JOIN LATERAL (
    SELECT p22.rekey(p22.token_v1(r.email, %(k1)s), %(k2)s) AS token
) AS t
WHERE
    r.batch = ANY(%(batches)s)
    AND NOT EXISTS (SELECT 1 FROM p22.block_list AS b WHERE b.token = t.token)
ON CONFLICT (trip_id) DO NOTHING;

-- step: block_v1
INSERT INTO p22.block_list (token, key_version)
VALUES (p22.token_v1(%(email)s, %(k1)s), 1)
ON CONFLICT (token) DO NOTHING;

-- step: block_v2
INSERT INTO p22.block_list (token, key_version)
VALUES (p22.rekey(p22.token_v1(%(email)s, %(k1)s), %(k2)s), 2)
ON CONFLICT (token) DO NOTHING;

-- step: delete_v1
DELETE FROM p22.trips WHERE token = p22.token_v1(%(email)s, %(k1)s);

-- step: delete_v2
DELETE FROM p22.trips WHERE token = p22.rekey(p22.token_v1(%(email)s, %(k1)s), %(k2)s);

-- step: expand
INSERT INTO p22.block_list (token, key_version)
SELECT
    p22.rekey(token, %(k2)s),
    2
FROM p22.block_list
WHERE key_version = 1
ON CONFLICT (token) DO NOTHING;

-- step: convert
UPDATE p22.trips
SET token = p22.rekey(token, %(k2)s), key_version = 2
WHERE key_version = 1;

-- step: prune
DELETE FROM p22.block_list WHERE key_version = 1;

-- step: version_1_left
SELECT count(*) FROM p22.trips WHERE key_version = 1;

-- step: converted_rows
SELECT trip_id, encode(token, 'hex'), key_version FROM p22.trips ORDER BY trip_id;

-- step: block_list
SELECT encode(token, 'hex'), key_version FROM p22.block_list ORDER BY key_version;

-- step: rows_of
SELECT count(*)
FROM p22.trips
WHERE trip_id IN (SELECT r.trip_id FROM p22.raw_trips AS r WHERE r.email = %(email)s);

-- step: totals
SELECT count(DISTINCT token), count(*) FROM p22.trips WHERE zone = %(zone)s;

-- step: z3_riders
SELECT count(DISTINCT email) FROM p22.raw_trips WHERE zone = 'z3';

-- step: ten_year_cells
SELECT zone, ten_years, count(DISTINCT token)
FROM p22.bands
GROUP BY zone, ten_years
ORDER BY zone, ten_years;

-- step: small_cells
SELECT zone, ten_years, count(DISTINCT token)
FROM p22.bands
GROUP BY zone, ten_years
HAVING count(DISTINCT token) < 5
ORDER BY zone, ten_years;

-- step: release_wide
SELECT zone, wide, count(DISTINCT token)
FROM p22.bands
GROUP BY zone, wide
HAVING count(DISTINCT token) >= 5
ORDER BY zone, wide;

-- step: release_ten_years
SELECT zone, ten_years, count(DISTINCT token)
FROM p22.bands
GROUP BY zone, ten_years
HAVING count(DISTINCT token) >= 5
ORDER BY zone, ten_years;

-- step: waiting
SELECT wait_event_type, wait_event
FROM pg_stat_activity
WHERE pid = %(pid)s AND wait_event_type = 'Lock';
