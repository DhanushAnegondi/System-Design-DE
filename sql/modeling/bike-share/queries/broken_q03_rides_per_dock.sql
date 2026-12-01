-- question: It divides all of a station's rides by today's capacity, including rides taken before it was resized.
-- reader: Capacity planner, deciding which station to resize.
SELECT
    s.station_id,
    s.capacity,
    s.valid_from::date AS capacity_since,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / s.capacity, 2) AS rides_per_dock
FROM bikeshare.dim_station AS s
INNER JOIN bikeshare.dim_station AS v ON s.station_id = v.station_id
LEFT JOIN bikeshare.fct_ride AS r ON v.station_key = r.start_station_key
WHERE s.is_current
GROUP BY s.station_key
ORDER BY s.station_id;
