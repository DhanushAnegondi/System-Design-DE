-- Expected pairs come from the window and the eight station IDs, never from the fact rows.
-- step: expected_pairs
WITH expected AS (
    SELECT to_char(d, 'YYYYMMDD')::integer AS date_key, 'ST-0' || n AS station_id
    FROM generate_series(date '2026-09-17', date '2026-09-30', interval '1 day') AS d
    CROSS JOIN generate_series(1, 8) AS n
),
actual AS (
    SELECT f.date_key, s.station_id, f.bikes_available
    FROM bikeshare.fct_station_day AS f
    INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key
)
SELECT count(*) FROM expected;
-- step: problems
WITH expected AS (
    SELECT to_char(d, 'YYYYMMDD')::integer AS date_key, 'ST-0' || n AS station_id
    FROM generate_series(date '2026-09-17', date '2026-09-30', interval '1 day') AS d
    CROSS JOIN generate_series(1, 8) AS n
),
actual AS (
    SELECT f.date_key, s.station_id, f.bikes_available
    FROM bikeshare.fct_station_day AS f
    INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key
)
SELECT 'missing' AS problem, e.date_key, e.station_id
FROM expected AS e LEFT JOIN actual AS a USING (date_key, station_id)
WHERE a.station_id IS NULL
UNION ALL
SELECT 'extra', a.date_key, a.station_id
FROM actual AS a LEFT JOIN expected AS e USING (date_key, station_id)
WHERE e.station_id IS NULL
UNION ALL
SELECT 'duplicate', date_key, station_id FROM actual
GROUP BY date_key, station_id HAVING count(*) > 1
ORDER BY 1, 2, 3;
