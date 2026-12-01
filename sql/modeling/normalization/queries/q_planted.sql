-- The cases the seed plants on purpose.
-- step: planted
SELECT 'member_without_ride' AS case_name, m.member_id FROM normalization.members AS m
WHERE NOT EXISTS (SELECT 1 FROM normalization.rides AS r WHERE r.member_id = m.member_id)
UNION ALL
SELECT 'station_without_ride', s.station_id FROM normalization.stations AS s
WHERE NOT EXISTS (
    SELECT 1 FROM normalization.rides AS r
    WHERE s.station_id IN (r.start_station_id, r.end_station_id)
)
UNION ALL
SELECT 'open_ride', ride_id FROM normalization.rides WHERE ended_at IS NULL
UNION ALL
SELECT 'same_name_two_zones', name FROM normalization.stations
GROUP BY name HAVING count(DISTINCT zone_id) = 2
ORDER BY 1, 2;
