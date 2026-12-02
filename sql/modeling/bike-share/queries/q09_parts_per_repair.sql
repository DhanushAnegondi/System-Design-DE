-- question: What do parts cost per repair, for each bike type?
-- reader: Workshop manager, deciding the parts budget.
WITH parts AS (
    SELECT
        repair_id,
        sum(cost_eur) AS parts_eur
    FROM bikeshare.fct_part_used
    GROUP BY repair_id
)

SELECT
    b.bike_type,
    count(*) AS repairs,
    sum(p.parts_eur) AS parts_eur,
    round(coalesce(sum(p.parts_eur), 0) / count(*), 2) AS eur_per_repair
FROM bikeshare.fct_bike_repair AS f
INNER JOIN bikeshare.dim_bike AS b ON f.bike_key = b.bike_key
LEFT JOIN parts AS p ON f.repair_id = p.repair_id
GROUP BY b.bike_type
ORDER BY b.bike_type;
