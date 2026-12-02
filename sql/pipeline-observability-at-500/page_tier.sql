WITH RECURSIVE reach(pipeline_id, downstream_id) AS (
  SELECT pipeline_id, pipeline_id FROM pipelines WHERE active
  UNION
  SELECT r.pipeline_id, d.downstream_id
  FROM reach r
  JOIN dependencies d ON d.upstream_id = r.downstream_id
  JOIN pipelines q ON q.pipeline_id = d.downstream_id AND q.active
),
tiers AS (
  SELECT r.pipeline_id, min(p.tier) AS page_tier
  FROM reach r JOIN pipelines p ON p.pipeline_id = r.downstream_id
  GROUP BY r.pipeline_id
)
UPDATE pipelines SET page_tier = t.page_tier
FROM tiers t
WHERE pipelines.pipeline_id = t.pipeline_id;
