-- step: views
BEGIN ISOLATION LEVEL READ COMMITTED;
CREATE VIEW day_revenue_live AS
SELECT ride_day, count(*) AS rides, sum(fare) AS revenue FROM rides GROUP BY ride_day;
CREATE MATERIALIZED VIEW day_revenue_mv AS SELECT * FROM day_revenue_live;
CREATE UNIQUE INDEX day_revenue_mv_day ON day_revenue_mv (ride_day);
DELETE FROM day_revenue;
INSERT INTO day_revenue SELECT * FROM day_revenue_live;
CREATE TABLE refresh_log (summary text PRIMARY KEY, as_of timestamptz NOT NULL);
INSERT INTO refresh_log VALUES ('day_revenue_mv', now()), ('day_revenue', now());
COMMIT;

-- step: refresh_job
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(270027);
REFRESH MATERIALIZED VIEW CONCURRENTLY day_revenue_mv;
UPDATE refresh_log SET as_of = greatest(as_of, now()) WHERE summary = 'day_revenue_mv';
COMMIT;

-- step: marks
CREATE TABLE ride_mark (
    mark_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ride_day date NOT NULL,
    marked_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION mark_ride_day() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        INSERT INTO ride_mark (ride_day) VALUES (OLD.ride_day);
    END IF;
    IF TG_OP <> 'DELETE' THEN
        INSERT INTO ride_mark (ride_day) VALUES (NEW.ride_day);
    END IF;
    RETURN NULL;
END
$$;
CREATE FUNCTION mark_all_days() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO ride_mark (ride_day) SELECT ride_day FROM day_revenue;
    RETURN NULL;
END
$$;
CREATE TRIGGER ride_mark_row AFTER INSERT OR UPDATE OR DELETE ON rides
    FOR EACH ROW EXECUTE FUNCTION mark_ride_day();
CREATE TRIGGER ride_mark_truncate AFTER TRUNCATE ON rides
    FOR EACH STATEMENT EXECUTE FUNCTION mark_all_days();

-- step: incremental_job
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(270028);
CREATE TEMP TABLE claimed (ride_day date) ON COMMIT DROP;
WITH taken AS (DELETE FROM ride_mark RETURNING ride_day)
INSERT INTO claimed SELECT DISTINCT ride_day FROM taken;
DELETE FROM day_revenue WHERE ride_day IN (SELECT ride_day FROM claimed);
INSERT INTO day_revenue (ride_day, rides, revenue)
SELECT ride_day, count(*), sum(fare)
FROM rides
WHERE ride_day IN (SELECT ride_day FROM claimed)
GROUP BY ride_day;
UPDATE refresh_log SET as_of = greatest(as_of, now()) WHERE summary = 'day_revenue';
COMMIT;

-- step: rebuild
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(270028);
DELETE FROM ride_mark;
DELETE FROM day_revenue;
INSERT INTO day_revenue (ride_day, rides, revenue)
SELECT ride_day, count(*), sum(fare) FROM rides GROUP BY ride_day;
UPDATE refresh_log SET as_of = greatest(as_of, now()) WHERE summary = 'day_revenue';
COMMIT;

-- step: compare
WITH base AS (
    SELECT ride_day, count(*) AS rides, sum(fare) AS revenue FROM rides GROUP BY ride_day
)
SELECT ride_day, s.rides AS summary_rides, s.revenue AS summary_revenue,
    b.rides AS base_rides, b.revenue AS base_revenue
FROM base AS b
FULL JOIN day_revenue AS s USING (ride_day)
WHERE (s.rides, s.revenue) IS DISTINCT FROM (b.rides, b.revenue)
    AND NOT EXISTS (
        SELECT FROM ride_mark AS m WHERE m.ride_day = coalesce(b.ride_day, s.ride_day)
    )
ORDER BY ride_day;

-- step: checks
SELECT summary, now() - as_of AS age FROM refresh_log ORDER BY summary;
SELECT count(*) AS pending_marks, min(marked_at) AS oldest_mark FROM ride_mark;

-- step: shortcut_unique_marks
ALTER TABLE ride_mark ADD CONSTRAINT one_mark_per_day UNIQUE (ride_day);
CREATE OR REPLACE FUNCTION mark_ride_day() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        INSERT INTO ride_mark (ride_day) VALUES (OLD.ride_day) ON CONFLICT (ride_day) DO NOTHING;
    END IF;
    IF TG_OP <> 'DELETE' THEN
        INSERT INTO ride_mark (ride_day) VALUES (NEW.ride_day) ON CONFLICT (ride_day) DO NOTHING;
    END IF;
    RETURN NULL;
END
$$;

-- step: shortcut_compute_first
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(270028);
CREATE TEMP TABLE fresh ON COMMIT DROP AS
SELECT ride_day, count(*) AS rides, sum(fare) AS revenue
FROM rides
WHERE ride_day IN (SELECT ride_day FROM ride_mark)
GROUP BY ride_day;
DELETE FROM ride_mark;
DELETE FROM day_revenue WHERE ride_day IN (SELECT ride_day FROM fresh);
INSERT INTO day_revenue SELECT * FROM fresh;
UPDATE refresh_log SET as_of = greatest(as_of, now()) WHERE summary = 'day_revenue';
COMMIT;
