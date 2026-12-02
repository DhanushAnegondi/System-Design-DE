-- freshness: minutes from the newest ride end to the load; NULL when there are no rides
SELECT date_diff('minute', max(r.ended_at), max(l.loaded_at)) AS age_minutes
FROM rides r JOIN loads l USING (day, revision)
WHERE r.day = $day AND r.revision = $revision;
