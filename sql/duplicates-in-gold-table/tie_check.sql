SELECT station_id, updated_at, count(*) AS copies FROM stations GROUP BY station_id, updated_at HAVING count(*) > 1
