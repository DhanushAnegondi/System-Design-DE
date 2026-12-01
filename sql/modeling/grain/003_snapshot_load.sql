-- M2: the nightly snapshot load, one transaction per batch, run in the order below.
-- Rows of the batch are inserted into snapshot_input first (revisions start at 1, no nulls).
-- One loader at a time (assumed).
-- date_key D stands for the midnight that ends day D; the station version used is the one in force
-- just before it: valid_from < at <= valid_to.
-- step: setup
CREATE TEMP TABLE snapshot_input (
    date_key integer NOT NULL, station_id text NOT NULL,
    source_revision integer NOT NULL CHECK (source_revision > 0),
    bikes_available integer NOT NULL CHECK (bikes_available >= 0)
);
CREATE TEMP TABLE snapshot_pick (
    date_key integer, station_id text, source_revision integer, bikes_available integer,
    station_key integer, versions bigint
);
CREATE TEMP TABLE snapshot_written (
    date_key integer, station_id text, station_key integer, bikes_available integer
);
CREATE TEMP TABLE snapshot_result (
    date_key integer, station_id text, source_revision integer, bikes_available integer,
    result text
);
-- step: clear
TRUNCATE snapshot_pick, snapshot_written, snapshot_result;
-- step: classify_batch
INSERT INTO snapshot_result
WITH ranked AS (
    SELECT DISTINCT *, max(source_revision) OVER (PARTITION BY date_key, station_id) AS top
    FROM snapshot_input
),
tops AS (
    SELECT date_key, station_id, count(*) AS n FROM ranked
    WHERE source_revision = top GROUP BY date_key, station_id
)
SELECT r.date_key, r.station_id, r.source_revision, r.bikes_available,
    CASE WHEN r.source_revision < r.top THEN 'stale' ELSE 'conflict' END
FROM ranked AS r
INNER JOIN tops AS t USING (date_key, station_id)
WHERE r.source_revision < r.top OR t.n > 1;
-- step: pick
INSERT INTO snapshot_pick
WITH ranked AS (
    SELECT DISTINCT *, max(source_revision) OVER (PARTITION BY date_key, station_id) AS top
    FROM snapshot_input
),
best AS (
    SELECT date_key, station_id, max(source_revision) AS source_revision,
        max(bikes_available) AS bikes_available
    FROM ranked WHERE source_revision = top
    GROUP BY date_key, station_id HAVING count(*) = 1
)
SELECT b.date_key, b.station_id, b.source_revision, b.bikes_available,
    min(s.station_key), count(s.station_key)
FROM best AS b
LEFT JOIN bikeshare.dim_station AS s
    ON b.station_id = s.station_id
    AND s.valid_from < to_date(b.date_key::text, 'YYYYMMDD') + 1
    AND s.valid_to >= to_date(b.date_key::text, 'YYYYMMDD') + 1
GROUP BY b.date_key, b.station_id, b.source_revision, b.bikes_available;
-- step: classify_version
INSERT INTO snapshot_result
SELECT p.date_key, p.station_id, p.source_revision, p.bikes_available,
    CASE WHEN p.versions = 0 THEN 'no_version' ELSE 'overlap' END
FROM snapshot_pick AS p
WHERE p.versions <> 1 AND NOT EXISTS (
    SELECT 1 FROM grain.station_night_load AS l
    WHERE l.date_key = p.date_key AND l.station_id = p.station_id
);
-- step: upsert_load
-- station_key is set on first insert only.
WITH written AS (
    INSERT INTO grain.station_night_load AS t
    SELECT p.date_key, p.station_id, coalesce(l.station_key, p.station_key),
        p.source_revision, p.bikes_available
    FROM snapshot_pick AS p
    LEFT JOIN grain.station_night_load AS l USING (date_key, station_id)
    WHERE l.station_key IS NOT NULL OR p.versions = 1
    ON CONFLICT (date_key, station_id) DO UPDATE
    SET source_revision = excluded.source_revision, bikes_available = excluded.bikes_available
    WHERE excluded.source_revision > t.source_revision
    RETURNING t.date_key, t.station_id, t.station_key, t.bikes_available
)
INSERT INTO snapshot_written SELECT * FROM written;
-- step: upsert_fact
INSERT INTO bikeshare.fct_station_day (date_key, station_key, bikes_available)
SELECT date_key, station_key, bikes_available FROM snapshot_written
ON CONFLICT (date_key, station_key) DO UPDATE SET bikes_available = excluded.bikes_available;
-- step: classify_rest
INSERT INTO snapshot_result
SELECT p.date_key, p.station_id, p.source_revision, p.bikes_available,
    CASE
        WHEN w.station_id IS NOT NULL THEN 'applied'
        WHEN p.source_revision < l.source_revision THEN 'stale'
        WHEN p.bikes_available = l.bikes_available THEN 'duplicate'
        ELSE 'conflict'
    END
FROM snapshot_pick AS p
INNER JOIN grain.station_night_load AS l USING (date_key, station_id)
LEFT JOIN snapshot_written AS w USING (date_key, station_id);
-- step: record_rejected
INSERT INTO grain.station_night_rejected
SELECT * FROM snapshot_result WHERE result NOT IN ('applied', 'duplicate')
ON CONFLICT DO NOTHING;
