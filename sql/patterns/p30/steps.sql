-- step: add_event
INSERT INTO stalls.dock_events
(topic, partition_id, log_offset, station_id, action, event_at)
VALUES (%(topic)s, %(partition)s, %(offset)s, %(station_id)s, %(action)s, %(event_at)s)
ON CONFLICT (topic, partition_id, log_offset) DO NOTHING

-- step: table
SELECT partition_id, log_offset, station_id, action, event_at::text
FROM stalls.dock_events
ORDER BY partition_id, log_offset

-- Freshness of the whole table. "now" is the check's stated time, never the machine clock.
-- step: table_freshness
SELECT
    count(*) AS row_count,
    max(event_at)::text AS newest_event_at,
    extract(EPOCH FROM %(now)s::timestamptz - max(event_at))::int AS age_s
FROM stalls.dock_events

-- Freshness per station, starting from the list of expected stations.
-- step: station_freshness
SELECT
    s.station_id,
    max(e.event_at)::text AS newest_event_at,
    extract(EPOCH FROM %(now)s::timestamptz - max(e.event_at))::int AS age_s
FROM stalls.station AS s
LEFT JOIN stalls.dock_events AS e ON s.station_id = e.station_id
GROUP BY s.station_id
ORDER BY s.station_id

-- step: deadline_from_expected_days
SELECT d.day, d.due_at, p.published_at, d.checked_at
FROM stalls.expected_day AS d
LEFT JOIN stalls.publications AS p
    ON d.day = p.day AND p.published_at <= d.checked_at
ORDER BY d.day

-- step: deadline_from_publications
SELECT day FROM stalls.publications ORDER BY day
