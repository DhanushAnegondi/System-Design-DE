-- Average per station over observed nights, with the window beside it: stations with different
-- observed nights are not a like-for-like comparison. A recorded zero counts; no reading is null.
-- step: snapshot_avg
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
SELECT e.station_id, count(a.bikes_available) AS observed, count(*) AS expected_nights,
    round(avg(a.bikes_available), 2) AS average_bikes, sum(a.bikes_available) AS readings_sum
FROM expected AS e LEFT JOIN actual AS a USING (date_key, station_id)
GROUP BY e.station_id ORDER BY e.station_id;
