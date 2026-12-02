SELECT ride_id, started_at, fare
FROM fct_ride
WHERE member_key = 7
ORDER BY started_at DESC
LIMIT 5
