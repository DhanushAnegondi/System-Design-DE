-- question: It divides all of a station's rides by today's capacity, including rides taken before it was resized.
-- reader: Capacity planner, deciding which station to resize.
WITH observed AS (
    SELECT
        min(full_date) AS first_day,
        max(full_date) + 1 AS end_day
    FROM bikeshare.dim_date
)

SELECT
    s.station_id,
    s.capacity,
    s.valid_from::date AS capacity_since,
    o.end_day - o.first_day AS days,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / (s.capacity * (o.end_day - o.first_day)), 3) AS per_dock_day
FROM bikeshare.dim_station AS s
CROSS JOIN observed AS o
INNER JOIN bikeshare.dim_station AS v ON s.station_id = v.station_id
LEFT JOIN bikeshare.fct_ride AS r ON v.station_key = r.start_station_key
WHERE s.is_current
GROUP BY s.station_key, o.first_day, o.end_day
ORDER BY s.station_id;
