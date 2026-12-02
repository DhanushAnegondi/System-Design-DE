SELECT station_key, count(*) AS rides
FROM fct_ride
GROUP BY station_key
ORDER BY station_key
