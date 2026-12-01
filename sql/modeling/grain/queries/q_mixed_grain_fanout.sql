-- Joining rides to repairs on bike alone: per bike, before and after the inner join.
-- step: mixed_grain_fanout
WITH rides AS (
    SELECT bike_key, array_agg(ride_id ORDER BY ride_id) AS ids, count(*) AS n,
        sum(fare_amount) AS fare
    FROM bikeshare.fct_ride GROUP BY bike_key
),
joined AS (
    SELECT r.bike_key, array_agg(r.ride_id ORDER BY r.ride_id) AS ids, count(*) AS n,
        sum(r.fare_amount) AS fare
    FROM bikeshare.fct_ride AS r
    INNER JOIN bikeshare.fct_bike_repair AS b ON r.bike_key = b.bike_key
    GROUP BY r.bike_key
)
SELECT a.bike_key, a.ids, a.n, a.fare, j.ids AS joined_ids, coalesce(j.n, 0) AS joined_rows,
    j.fare AS joined_fare
FROM rides AS a LEFT JOIN joined AS j ON a.bike_key = j.bike_key
ORDER BY a.bike_key;
