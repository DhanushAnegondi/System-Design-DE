-- step: create
CREATE TEMP TABLE day_totals ON COMMIT DROP AS
SELECT ride_day, station_key, station_name, count(*)::int AS rides, sum(fare) AS revenue
FROM joined
GROUP BY ride_day, station_key, station_name;

-- step: rows
SELECT station_key, station_name, rides, revenue::numeric(10, 2)
FROM day_totals ORDER BY station_key;
