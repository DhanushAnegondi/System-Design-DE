-- question: How many bikes are waiting at each station on an average night?
-- reader: Rebalancing team lead, deciding overnight van loads.
SELECT
    s.station_id,
    count(*) AS nights,
    round(avg(f.bikes_available), 1) AS bikes
FROM bikeshare.fct_station_day AS f
INNER JOIN bikeshare.dim_station AS s ON f.station_key = s.station_key
GROUP BY s.station_id
ORDER BY s.station_id;
