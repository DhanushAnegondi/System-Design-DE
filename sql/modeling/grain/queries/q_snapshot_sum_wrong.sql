-- Wrong as a fleet count: a sum over nights counts bike observations.
-- step: snapshot_sum_wrong
SELECT s.station_id, sum(f.bikes_available) AS bike_observations
FROM bikeshare.fct_station_day AS f
INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key
GROUP BY s.station_id ORDER BY s.station_id;
