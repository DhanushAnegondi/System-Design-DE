-- completeness, second count: rides stored but not listed
SELECT count(*) AS failing
FROM rides r
WHERE r.day = $day AND r.revision = $revision
  AND NOT EXISTS (SELECT 1 FROM expected_rides e
                  WHERE e.day = r.day AND e.revision = r.revision AND e.ride_id = r.ride_id);
