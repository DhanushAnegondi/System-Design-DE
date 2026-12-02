-- The parse job: one delivery per transaction (claim 12).
-- step: not_parsed
SELECT r.ingest_id FROM events.raw_delivery AS r
WHERE NOT EXISTS (SELECT 1 FROM events.outcome AS o WHERE o.ingest_id = r.ingest_id)
ORDER BY r.ingest_id;
-- step: rejected
SELECT ingest_id FROM events.outcome WHERE outcome = 'rejected' ORDER BY ingest_id;
-- step: head
SELECT
    (body_text::jsonb ->> 'schema_version')::integer,
    jsonb_array_length(body_text::jsonb -> 'payload' -> 'readings')
FROM events.raw_delivery
WHERE ingest_id = %(ingest_id)s;
-- A temperature that is present must be a number or JSON null.
-- step: bad_types
SELECT count(*)
FROM events.raw_delivery AS d,
    jsonb_array_elements(d.body_text::jsonb -> 'payload' -> 'readings') AS r
WHERE d.ingest_id = %(ingest_id)s
    AND jsonb_typeof(r -> %(temp_key)s) NOT IN ('number', 'null');
-- step: insert_event
INSERT INTO events.event
    (event_id, event_type, device_id, shop_id, sent_at, door_open_s, body)
SELECT
    b ->> 'event_id', b ->> 'type', b ->> 'device_id', b ->> 'shop_id',
    (b ->> 'sent_at')::timestamptz, (b -> 'payload' ->> 'door_open_s')::integer, b
FROM (
    SELECT body_text::jsonb AS b FROM events.raw_delivery WHERE ingest_id = %(ingest_id)s
) AS d
ON CONFLICT (event_id) DO NOTHING
RETURNING event_id;
-- step: same_body
SELECT e.body = d.body_text::jsonb
FROM events.raw_delivery AS d
INNER JOIN events.event AS e ON e.event_id = d.body_text::jsonb ->> 'event_id'
WHERE d.ingest_id = %(ingest_id)s;
-- step: insert_readings
INSERT INTO events.reading (device_id, probe, read_at, temp_c, event_id)
SELECT
    b ->> 'device_id', r ->> 'probe', (r ->> 'read_at')::timestamptz,
    (r ->> %(temp_key)s)::numeric, b ->> 'event_id'
FROM (
    SELECT body_text::jsonb AS b FROM events.raw_delivery WHERE ingest_id = %(ingest_id)s
) AS d,
    jsonb_array_elements(d.b -> 'payload' -> 'readings') AS r
ON CONFLICT (device_id, probe, read_at) DO NOTHING
RETURNING probe;
-- step: record
INSERT INTO events.outcome (ingest_id, schema_version, outcome, reason)
VALUES (%(ingest_id)s, %(schema_version)s, %(outcome)s, %(reason)s)
ON CONFLICT (ingest_id) DO UPDATE
SET schema_version = excluded.schema_version, outcome = excluded.outcome, reason = excluded.reason;
