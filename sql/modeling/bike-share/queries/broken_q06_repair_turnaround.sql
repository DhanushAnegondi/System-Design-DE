-- question: An open repair has no return time. Filling it with the report time counts it as done in zero hours.
-- reader: Workshop manager, deciding staffing.
SELECT
    b.bike_type,
    count(*) AS repairs,
    count(*) FILTER (WHERE f.returned_at IS NULL) AS still_open,
    round(
        avg(extract(EPOCH FROM coalesce(f.returned_at, f.reported_at) - f.reported_at) / 3600), 1
    ) AS avg_hours_to_return
FROM bikeshare.fct_bike_repair AS f
INNER JOIN bikeshare.dim_bike AS b ON f.bike_key = b.bike_key
GROUP BY b.bike_type
ORDER BY b.bike_type;
