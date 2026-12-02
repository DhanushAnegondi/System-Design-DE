-- question: bikes_available is a level counted each night. Adding it across nights gives bike-nights, not bikes.
-- reader: Rebalancing team lead, deciding overnight van loads.
SELECT
    s.station_id,
    count(*) AS nights,
    sum(f.bikes_available) AS bikes
FROM bikeshare.fct_station_day AS f
INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key
GROUP BY s.station_id
ORDER BY s.station_id;
