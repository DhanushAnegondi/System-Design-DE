-- claims 1 to 3: the totals that look right
SELECT count(*) AS stored, count(DISTINCT ride_id) AS distinct_ids,
       count(fare_cents) AS count_fare_cents
FROM rides
WHERE day = $day AND revision = $revision;
