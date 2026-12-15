-- step: schema
CREATE TABLE riders (rider_id text PRIMARY KEY);
CREATE TABLE rides (
    ride_id text PRIMARY KEY,
    rider_id text NOT NULL REFERENCES riders,
    ride_day date NOT NULL,
    fare numeric(8, 2) NOT NULL CHECK (fare >= 0 AND fare <= 500)
);
CREATE TABLE ride_in (
    batch_id text NOT NULL,
    row_num int NOT NULL,
    ride_id text,
    rider_id text,
    ride_day text,
    fare text,
    PRIMARY KEY (batch_id, row_num)
);
CREATE TABLE rejects (
    batch_id text NOT NULL,
    row_num int NOT NULL,
    code text NOT NULL,
    reason text NOT NULL,
    rejected_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (batch_id, row_num)
);

-- step: load_function
CREATE FUNCTION load_batch(p_batch text, p_max_reject_share numeric DEFAULT 1)
RETURNS TABLE (inserted int, repeats int, rejected int)
LANGUAGE plpgsql AS $$
DECLARE
    r ride_in%ROWTYPE;
    kept rides%ROWTYPE;
    new_rows int;
    staged int := 0;
    bad_code text;
    bad_reason text;
BEGIN
    inserted := 0;
    repeats := 0;
    rejected := 0;
    FOR r IN SELECT * FROM ride_in WHERE batch_id = p_batch ORDER BY ride_id, row_num LOOP
        staged := staged + 1;
        bad_code := NULL;
        BEGIN
            INSERT INTO rides (ride_id, rider_id, ride_day, fare)
            VALUES (r.ride_id, r.rider_id, r.ride_day::date, r.fare::numeric(8, 2))
            ON CONFLICT (ride_id) DO NOTHING;
            GET DIAGNOSTICS new_rows = ROW_COUNT;
            IF new_rows = 1 THEN
                inserted := inserted + 1;
            ELSE
                SELECT * INTO STRICT kept FROM rides WHERE ride_id = r.ride_id;
                IF (kept.rider_id, kept.ride_day, kept.fare)
                    IS NOT DISTINCT FROM (r.rider_id, r.ride_day::date, r.fare::numeric(8, 2))
                THEN
                    repeats := repeats + 1;
                ELSE
                    bad_code := 'conflict';
                    bad_reason := 'a stored ride with this id differs';
                END IF;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            IF left(SQLSTATE, 2) NOT IN ('22', '23') THEN
                RAISE;
            END IF;
            bad_code := SQLSTATE;
            bad_reason := SQLERRM;
        END;
        IF bad_code IS NULL THEN
            DELETE FROM rejects WHERE batch_id = r.batch_id AND row_num = r.row_num;
        ELSE
            rejected := rejected + 1;
            INSERT INTO rejects (batch_id, row_num, code, reason)
            VALUES (r.batch_id, r.row_num, bad_code, bad_reason)
            ON CONFLICT (batch_id, row_num) DO UPDATE
                SET code = excluded.code, reason = excluded.reason;
        END IF;
    END LOOP;
    IF staged > 0 AND rejected > p_max_reject_share * staged THEN
        RAISE EXCEPTION 'batch %: % of % rows rejected', p_batch, rejected, staged;
    END IF;
    RETURN NEXT;
END
$$;

-- step: call_load
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT * FROM load_batch('b1');
COMMIT;

-- step: call_load_limit
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT * FROM load_batch('b1', 0.20);
COMMIT;

-- step: rejects
SELECT r.row_num, i.ride_id, r.code, r.reason
FROM rejects AS r
JOIN ride_in AS i USING (batch_id, row_num)
WHERE r.batch_id = 'b1'
ORDER BY r.row_num;

-- step: add_rule_not_valid
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
ALTER TABLE rides ADD CONSTRAINT ride_fare_cap CHECK (fare <= 100) NOT VALID;
COMMIT;

-- step: validate
BEGIN ISOLATION LEVEL READ COMMITTED;
ALTER TABLE rides VALIDATE CONSTRAINT ride_fare_cap;
COMMIT;

-- step: not_null_in_steps
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
ALTER TABLE rides ADD COLUMN zone text;
COMMIT;
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
ALTER TABLE rides ADD CONSTRAINT ride_zone_present CHECK (zone IS NOT NULL) NOT VALID;
COMMIT;
BEGIN ISOLATION LEVEL READ COMMITTED;
UPDATE rides SET zone = 'z1' WHERE zone IS NULL;
COMMIT;
BEGIN ISOLATION LEVEL READ COMMITTED;
ALTER TABLE rides VALIDATE CONSTRAINT ride_zone_present;
COMMIT;
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
ALTER TABLE rides ALTER COLUMN zone SET NOT NULL;
COMMIT;

-- step: duplicates
SELECT ride_id, count(*) FROM rides GROUP BY ride_id HAVING count(*) > 1;

-- step: checks
SELECT i.batch_id, count(*) AS staged, count(r.row_num) AS rejected,
    min(r.rejected_at) AS oldest_reject
FROM ride_in AS i
LEFT JOIN rejects AS r USING (batch_id, row_num)
GROUP BY i.batch_id
ORDER BY i.batch_id;
SELECT count(*) AS nan_fares FROM rides WHERE fare = 'NaN';
