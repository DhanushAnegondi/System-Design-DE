-- The same question from the flattened station copy, then the difference between the two.
-- step: revenue_flat
SELECT d.zone_id, count(*) AS rides, sum(r.fare) AS fare
FROM normalization.rides AS r
INNER JOIN normalization.dim_station AS d ON r.start_station_id = d.station_id
WHERE r.ended_at IS NOT NULL
GROUP BY d.zone_id ORDER BY d.zone_id;
-- step: revenue_diff
SELECT zone_id, a.rides, b.rides, a.fare, b.fare
FROM (
SELECT s.zone_id, count(*) AS rides, sum(r.fare) AS fare
FROM normalization.rides AS r
INNER JOIN normalization.stations AS s ON r.start_station_id = s.station_id
WHERE r.ended_at IS NOT NULL
GROUP BY s.zone_id
) AS a
FULL JOIN (
SELECT d.zone_id, count(*) AS rides, sum(r.fare) AS fare
FROM normalization.rides AS r
INNER JOIN normalization.dim_station AS d ON r.start_station_id = d.station_id
WHERE r.ended_at IS NOT NULL
GROUP BY d.zone_id
) AS b USING (zone_id)
WHERE (a.rides, a.fare) IS DISTINCT FROM (b.rides, b.fare);
