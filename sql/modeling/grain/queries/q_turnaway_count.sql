-- Attempts (rows) and identified people (distinct member_id, not version key) per station.
-- step: turnaway_count
SELECT s.station_id, count(*) AS attempts, count(DISTINCT m.member_id) AS members
FROM grain.fct_dock_turnaway AS t
INNER JOIN bikeshare.dim_station AS s ON t.station_key = s.station_key
INNER JOIN bikeshare.dim_member AS m ON t.member_key = m.member_key
GROUP BY s.station_id ORDER BY s.station_id;
-- step: same_member_two_versions
SELECT count(*) AS attempts, count(DISTINCT t.member_key) AS member_keys,
    count(DISTINCT m.member_id) AS people
FROM grain.fct_dock_turnaway AS t
INNER JOIN bikeshare.dim_member AS m ON t.member_key = m.member_key
WHERE t.turnaway_id IN ('TA-001', 'TA-002');
