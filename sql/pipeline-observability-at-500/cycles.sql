WITH RECURSIVE walk(start_id, at_id) AS (
  SELECT upstream_id, downstream_id FROM dependencies
  UNION
  SELECT w.start_id, d.downstream_id FROM walk w JOIN dependencies d ON d.upstream_id = w.at_id
)
SELECT start_id FROM walk WHERE start_id = at_id ORDER BY start_id;
