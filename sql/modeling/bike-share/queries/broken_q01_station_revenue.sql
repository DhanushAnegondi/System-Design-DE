-- question: The join goes through the station id, so a ride matches every version of its station and is counted once for each.
-- reader: Operations lead, deciding where to add docks.
SELECT
    s.station_id,
    count(*) AS rides,
    sum(r.fare_amount) AS revenue_eur
FROM bikeshare.fct_ride AS r
INNER JOIN bikeshare.dim_station AS k ON r.start_station_key = k.station_key
INNER JOIN bikeshare.dim_station AS s ON k.station_id = s.station_id
GROUP BY s.station_id
ORDER BY s.station_id;
