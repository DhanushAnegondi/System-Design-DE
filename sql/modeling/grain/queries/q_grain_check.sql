-- Keys that appear more than once at each fact's business grain. Snapshots: station, not version.
-- step: grain_check
SELECT 'fct_station_day' AS fact, f.date_key || ' ' || s.station_id AS grain_key, count(*) AS rows
FROM bikeshare.fct_station_day AS f
INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key
GROUP BY f.date_key, s.station_id HAVING count(*) > 1
UNION ALL
SELECT 'fct_ride', ride_id, count(*) FROM bikeshare.fct_ride GROUP BY ride_id HAVING count(*) > 1
UNION ALL
SELECT 'fct_bike_repair', repair_id, count(*) FROM bikeshare.fct_bike_repair
GROUP BY repair_id HAVING count(*) > 1
UNION ALL
SELECT 'fct_dock_turnaway', turnaway_id, count(*) FROM grain.fct_dock_turnaway
GROUP BY turnaway_id HAVING count(*) > 1;
