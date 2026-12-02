-- Broken on purpose: joins the station label reached through the normalized path, so rides
-- from a name that two zones share are counted once in each.
-- step: name_join
SELECT d.zone_id, count(*) AS rides, sum(r.fare) AS fare
FROM normalization.rides AS r
INNER JOIN normalization.stations AS s ON r.start_station_id = s.station_id
INNER JOIN normalization.dim_station AS d ON s.name = d.name
WHERE r.ended_at IS NOT NULL
GROUP BY d.zone_id ORDER BY d.zone_id;
-- step: name_join_repeats
SELECT count(*) AS rides_repeated, min(ride_id) AS first_ride
FROM (
SELECT r.ride_id
FROM normalization.rides AS r
INNER JOIN normalization.stations AS s ON r.start_station_id = s.station_id
INNER JOIN normalization.dim_station AS d ON s.name = d.name
WHERE r.ended_at IS NOT NULL
GROUP BY r.ride_id HAVING count(*) > 1
) AS repeated;
