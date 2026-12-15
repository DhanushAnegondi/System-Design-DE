-- step: create
-- CASE tests the text before any branch casts it.
CREATE TEMP TABLE checked ON COMMIT DROP AS
SELECT row_no, ride_day, ride_id, station_id, fare,
    CASE
        WHEN coalesce(ride_id, '') = '' THEN 'no ride id'
        WHEN coalesce(btrim(station_id), '') = '' THEN 'no station'
        WHEN coalesce(fare, '') = '' THEN 'no fare'
        WHEN NOT pg_input_is_valid(fare, 'numeric(8,2)') THEN 'not a number'
        WHEN fare::numeric(8, 2) = 'NaN' THEN 'NaN'
        -- The sign is tested before rounding, so -0.004 is rejected, not stored as 0.00.
        WHEN fare::numeric < 0 THEN 'below zero'
    END AS reason
FROM day_rows;

-- step: rows
SELECT row_no, ride_id, reason FROM checked ORDER BY row_no;
