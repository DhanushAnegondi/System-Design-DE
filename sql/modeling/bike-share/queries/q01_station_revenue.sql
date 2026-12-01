-- question: How much ride revenue starts at each station?
-- reader: Operations lead, deciding where to add docks.
SELECT
    s.station_id,
    count(*) AS rides,
    sum(r.fare_amount) AS revenue_eur
FROM bikeshare.fct_ride AS r
INNER JOIN bikeshare.dim_station AS s ON r.start_station_key = s.station_key
GROUP BY s.station_id
ORDER BY s.station_id;
