-- Recorded fares of completed rides by the start station's current zone, from 3NF tables.
-- step: revenue_3nf
SELECT s.zone_id, count(*) AS rides, sum(r.fare) AS fare
FROM normalization.rides AS r
INNER JOIN normalization.stations AS s ON r.start_station_id = s.station_id
WHERE r.ended_at IS NOT NULL
GROUP BY s.zone_id ORDER BY s.zone_id;
