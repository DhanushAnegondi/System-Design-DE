-- One row per completed ride.
-- step: transaction_sample
SELECT ride_id, start_date_key, member_key, start_station_key, started_at, fare_amount
FROM bikeshare.fct_ride ORDER BY ride_id LIMIT 5;
