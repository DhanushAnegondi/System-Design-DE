-- step: create
CREATE TEMP TABLE joined ON COMMIT DROP AS
SELECT a.ride_day, a.ride_id,
    coalesce(s.station_id, 'unknown') AS station_key,
    coalesce(s.station_name, 'unknown') AS station_name,
    a.fare
FROM accepted AS a
LEFT JOIN b4.stations AS s ON s.station_id = a.station_id;

-- step: rows
SELECT ride_id, station_name, fare FROM joined ORDER BY ride_id;

-- step: in_out
SELECT (SELECT count(*) FROM accepted), (SELECT sum(fare) FROM accepted),
    (SELECT count(*) FROM joined), (SELECT sum(fare) FROM joined);
