-- claim 6: an inner join silently drops rides with an unknown station
SELECT count(*) AS joined
FROM rides r JOIN stations s ON s.station_id = r.station_id
WHERE r.day = $day AND r.revision = $revision;
