-- claim 8: max and sum of no rows are NULL, count is 0
SELECT count(*) AS count_star, max(ended_at) AS max_ended_at, sum(fare_cents) AS sum_fare_cents
FROM rides
WHERE day = $day AND revision = $revision;
