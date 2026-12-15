-- question: How many rides start per dock and day, using the capacity in force at the time?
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
    d.days,
    count(r.ride_id) AS rides,
    round(count(r.ride_id)::numeric / (s.capacity * d.days), 3) AS per_dock_day
FROM bikeshare.dim_station AS s
CROSS JOIN observed AS o
CROSS JOIN LATERAL (
    SELECT
        least(s.valid_to::date, o.end_day)
        - greatest(s.valid_from::date, o.first_day) AS days
) AS d
LEFT JOIN bikeshare.fct_ride AS r ON s.station_key = r.start_station_key
GROUP BY s.station_key, d.days
ORDER BY s.station_id, s.valid_from;
