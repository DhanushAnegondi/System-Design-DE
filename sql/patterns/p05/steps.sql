-- step: start_at
SELECT next_offset FROM dedup.position WHERE topic = %(topic)s AND partition_no = %(partition)s
-- step: offset_done
SELECT 1 FROM dedup.outcome
WHERE topic = %(topic)s AND partition_no = %(partition)s AND offset_no = %(offset)s
-- step: read_seen
SELECT first_received_at, content_hash FROM dedup.seen WHERE event_id = %(event_id)s
-- step: write_seen
INSERT INTO dedup.seen (event_id, first_received_at, content_hash)
VALUES (%(event_id)s, %(received_at)s, %(content_hash)s)
ON CONFLICT (event_id) DO UPDATE
SET first_received_at = excluded.first_received_at, content_hash = excluded.content_hash
-- step: add_reading
INSERT INTO dedup.readings
VALUES (
    %(topic)s, %(partition)s, %(offset)s, %(event_id)s, %(sensor_id)s, %(measured_at)s,
    %(temperature)s, %(received_at)s
)
ON CONFLICT DO NOTHING
-- step: add_outcome
INSERT INTO dedup.outcome
VALUES (%(topic)s, %(partition)s, %(offset)s, %(event_id)s, %(outcome)s, %(content)s::jsonb)
ON CONFLICT DO NOTHING
-- step: set_position
INSERT INTO dedup.position VALUES (%(topic)s, %(partition)s, %(offset)s + 1)
ON CONFLICT (topic, partition_no) DO UPDATE SET next_offset = excluded.next_offset
-- step: outcomes
SELECT offset_no, event_id, outcome FROM dedup.outcome ORDER BY offset_no
-- step: reading_offsets
SELECT offset_no FROM dedup.readings ORDER BY offset_no
-- step: conflicts
SELECT offset_no, content FROM dedup.outcome WHERE outcome = 'conflict' ORDER BY offset_no
-- step: seen
SELECT event_id, to_char(first_received_at AT TIME ZONE 'UTC', 'HH24:MI')
FROM dedup.seen ORDER BY event_id
-- step: next_offset
SELECT next_offset FROM dedup.position
