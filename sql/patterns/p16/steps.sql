-- step: apply_if_newer
INSERT INTO ordering.bike_status AS t (bike_id, seq, status)
VALUES (%(bike_id)s, %(seq)s, %(status)s)
ON CONFLICT (bike_id) DO UPDATE SET seq = excluded.seq, status = excluded.status
WHERE t.seq < excluded.seq
RETURNING bike_id
-- step: read_stored
SELECT seq, status FROM ordering.bike_status WHERE bike_id = %(bike_id)s
-- step: hold
INSERT INTO ordering.held_events
VALUES (%(topic)s, %(partition)s, %(offset)s, %(bike_id)s, %(seq)s, %(status)s)
ON CONFLICT DO NOTHING
-- step: apply_last_arrival
INSERT INTO ordering.bike_status_last (bike_id, seq, status)
VALUES (%(bike_id)s, %(seq)s, %(status)s)
ON CONFLICT (bike_id) DO UPDATE SET seq = excluded.seq, status = excluded.status
-- step: checked_rows
SELECT bike_id, seq, status FROM ordering.bike_status ORDER BY bike_id
-- step: last_rows
SELECT bike_id, seq, status FROM ordering.bike_status_last ORDER BY bike_id
-- step: held_rows
SELECT partition_no, offset_no, bike_id, seq, status FROM ordering.held_events
ORDER BY partition_no, offset_no
