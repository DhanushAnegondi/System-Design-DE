-- completeness: listed rides that are not stored
SELECT count(*) AS failing
FROM expected_rides e
WHERE e.day = $day AND e.revision = $revision
  AND NOT EXISTS (SELECT 1 FROM rides r
                  WHERE r.day = e.day AND r.revision = e.revision AND r.ride_id = e.ride_id);
