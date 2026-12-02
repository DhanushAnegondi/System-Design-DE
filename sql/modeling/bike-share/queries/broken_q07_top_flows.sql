-- question: It groups by version key, so a resized station splits one route into several smaller rows.
-- reader: Rebalancing team lead, planning van routes.
SELECT
    a.station_id AS from_station,
    z.station_id AS to_station,
    count(*) AS rides
FROM bikeshare.fct_ride AS r
INNER JOIN bikeshare.dim_station AS a ON r.start_station_key = a.station_key
INNER JOIN bikeshare.dim_station AS z ON r.end_station_key = z.station_key
WHERE a.station_id <> z.station_id
GROUP BY a.station_key, z.station_key
ORDER BY rides DESC, from_station ASC, to_station ASC
LIMIT 5;
