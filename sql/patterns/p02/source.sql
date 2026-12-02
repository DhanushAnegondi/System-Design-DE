-- Reads on the source. Masking happens here, so real values never leave in the result.
-- step: repeatable_read
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
-- step: riders_masked
SELECT rider_id,
    encode(hmac(nullif(lower(btrim(email)), ''), %(key)s::text, 'sha256'), 'hex') AS email_token,
    right(phone, 2) AS phone_last2,
    extract(year FROM birth_date)::integer AS birth_year,
    home_zone
FROM p02_src.riders ORDER BY rider_id;
-- step: tickets_masked
SELECT ticket_id,
    encode(hmac(nullif(lower(btrim(email)), ''), %(key)s::text, 'sha256'), 'hex') AS email_token,
    topic
FROM p02_src.tickets ORDER BY ticket_id;
-- The same join without trimming and lower-casing.
-- step: join_raw
SELECT t.ticket_id, r.rider_id
FROM p02_src.tickets t
JOIN p02_src.riders r
    ON hmac(t.email, %(key)s::text, 'sha256') = hmac(r.email, %(key)s::text, 'sha256')
ORDER BY t.ticket_id;
-- Hash every candidate number; compare with an unkeyed and with a keyed hash of each stored phone.
-- step: guess_phones
WITH candidates AS (
    SELECT '555-01' || lpad(n::text, 2, '0') AS phone FROM generate_series(0, 99) AS n
), guesses AS (
    SELECT sha256(convert_to(phone, 'UTF8')) AS digest FROM candidates
)
SELECT (SELECT count(*) FROM candidates) AS candidates,
    count(*) AS stored_phones,
    count(*) FILTER (
        WHERE sha256(convert_to(phone, 'UTF8')) IN (SELECT digest FROM guesses)
    ) AS found_unkeyed,
    count(*) FILTER (
        WHERE hmac(phone, %(key)s::text, 'sha256') IN (SELECT digest FROM guesses)
    ) AS found_in_keyed
FROM p02_src.riders WHERE phone IS NOT NULL;
-- step: add_ticket
INSERT INTO p02_src.tickets VALUES (%(ticket_id)s, %(email)s, %(topic)s);
-- step: move_rider
UPDATE p02_src.riders SET home_zone = %(home_zone)s WHERE rider_id = %(rider_id)s;
-- step: add_column
ALTER TABLE p02_src.riders ADD COLUMN national_id text;
