-- question: The join repeats a repair once per part, so repairs are over-counted and the average is per part line.
-- reader: Workshop manager, deciding the parts budget.
SELECT
    b.bike_type,
    count(*) AS repairs,
    sum(p.cost_eur) AS parts_eur,
    round(avg(p.cost_eur), 2) AS eur_per_repair
FROM bikeshare.fct_bike_repair AS f
INNER JOIN bikeshare.dim_bike AS b ON f.bike_key = b.bike_key
LEFT JOIN bikeshare.fct_part_used AS p ON f.repair_id = p.repair_id
GROUP BY b.bike_type
ORDER BY b.bike_type;
