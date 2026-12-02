-- consistency: rides whose station is unknown
SELECT count(*) AS failing
FROM rides r
WHERE r.day = $day AND r.revision = $revision
  AND NOT EXISTS (SELECT 1 FROM stations s WHERE s.station_id = r.station_id);
