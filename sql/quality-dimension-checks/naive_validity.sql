-- claim 4: NOT (rule) misses the empty fares
SELECT count(*) AS failing
FROM rides
WHERE day = $day AND revision = $revision AND NOT (fare_cents >= 0);
