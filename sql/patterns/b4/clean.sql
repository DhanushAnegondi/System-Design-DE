-- step: create
-- One spelling first, then remove exact repeats. One ride id with two contents is held, not picked.
CREATE TEMP TABLE cleaned ON COMMIT DROP AS
SELECT DISTINCT ride_day, ride_id, lower(btrim(station_id)) AS station_id,
    fare::numeric(8, 2) AS fare
FROM checked
WHERE reason IS NULL;

CREATE TEMP TABLE held_rows ON COMMIT DROP AS
SELECT * FROM cleaned
WHERE ride_id IN (SELECT ride_id FROM cleaned GROUP BY ride_id HAVING count(*) > 1);

CREATE TEMP TABLE accepted ON COMMIT DROP AS
SELECT * FROM cleaned WHERE ride_id NOT IN (SELECT ride_id FROM held_rows);

-- step: rows
SELECT ride_id, station_id, fare FROM accepted ORDER BY ride_id;
