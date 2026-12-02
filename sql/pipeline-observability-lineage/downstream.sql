-- everything downstream of one dataset
WITH RECURSIVE edges AS (
  SELECT DISTINCT i.dataset AS source, o.dataset AS target
  FROM run_inputs i JOIN run_outputs o USING (run_id)
),
affected(dataset) AS (
  SELECT target FROM edges WHERE source = $dataset
  UNION
  SELECT e.target FROM edges e JOIN affected a ON e.source = a.dataset
)
SELECT dataset FROM affected ORDER BY dataset;
