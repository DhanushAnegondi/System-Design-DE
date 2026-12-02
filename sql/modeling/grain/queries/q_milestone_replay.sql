-- One milestone (pickup). RP-900 and RP-901 are not in the seed. RP-901 has a repair time and no
-- pickup, which the original CHECK accepts.
-- step: seed_repair
INSERT INTO bikeshare.fct_bike_repair
    (repair_id, bike_key, station_key, reported_at, repaired_at)
VALUES
    ('RP-900', 1, 1, '2026-09-20 09:00', NULL),
    ('RP-901', 1, 1, '2026-09-20 09:00', '2026-09-20 10:00');
-- step: pickup
UPDATE bikeshare.fct_bike_repair SET picked_up_at = %(at)s::timestamp
WHERE repair_id = %(id)s AND picked_up_at IS NULL AND %(at)s::timestamp >= reported_at
    AND (repaired_at IS NULL OR repaired_at >= %(at)s::timestamp)
RETURNING repair_id, picked_up_at::text;
-- step: classify
SELECT CASE
    WHEN r.repair_id IS NULL THEN 'missing_repair'
    WHEN %(at)s::timestamp IS NULL THEN 'missing_time'
    WHEN %(at)s::timestamp < r.reported_at THEN 'before_report'
    WHEN %(at)s::timestamp = r.picked_up_at THEN 'duplicate'
    WHEN r.picked_up_at IS NOT NULL THEN 'conflict'
    ELSE 'after_repair'
END
FROM (SELECT 1) AS one
LEFT JOIN bikeshare.fct_bike_repair AS r ON r.repair_id = %(id)s;
-- step: record_conflict
INSERT INTO grain.repair_milestone_conflict VALUES (%(id)s, 'picked_up', %(at)s::timestamp)
ON CONFLICT DO NOTHING;
-- step: stored
SELECT picked_up_at::text FROM bikeshare.fct_bike_repair WHERE repair_id = %(id)s;
-- step: conflicts
SELECT proposed_at::text FROM grain.repair_milestone_conflict
WHERE repair_id = 'RP-900' ORDER BY proposed_at;
