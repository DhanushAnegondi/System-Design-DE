-- question: How many rides start per dock, using the capacity in force at the time?
-- reader: Capacity planner, deciding which station to resize.
SELECT
    s.station_id,
    s.capacity,
    s.valid_from::date AS capacity_since,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / s.capacity, 2) AS rides_per_dock
FROM bikeshare.dim_station AS s
LEFT JOIN bikeshare.fct_ride AS r ON s.station_key = r.start_station_key
GROUP BY s.station_key
ORDER BY s.station_id, s.valid_from;
