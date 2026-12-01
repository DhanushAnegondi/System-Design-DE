-- State snapshots and the questions the page asks.
-- step: state_outcome
SELECT ingest_id, schema_version, outcome, reason FROM events.outcome ORDER BY ingest_id;
-- step: state_event
SELECT event_id, device_id, schema_version, door_open_s FROM events.event ORDER BY event_id;
-- step: state_reading
SELECT device_id, probe, to_char(read_at, 'HH24:MI'), temp_c, event_id
FROM events.reading
ORDER BY device_id, probe, read_at;
-- step: counts
SELECT
    (SELECT count(*) FROM events.event),
    (SELECT count(*) FROM events.reading),
    (SELECT count(*) FROM events.outcome);
-- step: door_total
SELECT sum(door_open_s) FROM events.event;
-- Wrong: the door figure repeats on every reading row.
-- step: door_total_joined
SELECT sum(e.door_open_s)
FROM events.event AS e
INNER JOIN events.reading AS r ON r.event_id = e.event_id;
-- step: flat
SELECT e.event_id, e.door_open_s, r.probe, to_char(r.read_at, 'HH24:MI'), r.temp_c
FROM events.event AS e
INNER JOIN events.reading AS r ON r.event_id = e.event_id
ORDER BY e.event_id, r.probe;
-- By reading time, so a late message does not replace a newer value.
-- step: latest
SELECT DISTINCT ON (device_id, probe) device_id, probe, to_char(read_at, 'HH24:MI'), temp_c
FROM events.reading
ORDER BY device_id, probe, read_at DESC;
-- step: f2_average
SELECT round(avg(temp_c), 2), count(*), count(temp_c) FROM events.reading WHERE device_id = 'F2';
-- step: json_vs_jsonb
SELECT '{"a":1,"a":2}'::json::text, '{"a":1,"a":2}'::jsonb::text;
-- d1 against d4: same text, same jsonb content.
-- step: same_content
SELECT a.body_text = b.body_text, a.body_text::jsonb = b.body_text::jsonb
FROM events.raw_delivery AS a, events.raw_delivery AS b
WHERE a.ingest_id = 1 AND b.ingest_id = 4;
-- ->, ->>, jsonb_typeof and ? on temp_c. The casts to text keep JSON null apart from SQL NULL.
-- step: null_vs_missing
SELECT
    c.label, (r -> 'temp_c')::text, r ->> 'temp_c', jsonb_typeof(r -> 'temp_c'), r ? 'temp_c'
FROM (VALUES (3, 'bottom', 'd3 bottom: JSON null'), (5, 'top', 'd5 top: key missing'))
    AS c (ingest_id, probe, label)
INNER JOIN events.raw_delivery AS d ON d.ingest_id = c.ingest_id
CROSS JOIN LATERAL jsonb_array_elements(d.body_text::jsonb -> 'payload' -> 'readings') AS r
WHERE r ->> 'probe' = c.probe
ORDER BY c.ingest_id;
-- One row per element of every delivery, read as text (schema-on-read).
-- step: per_delivery
SELECT
    d.ingest_id,
    d.body_text::jsonb ->> 'event_id',
    (d.body_text::jsonb ->> 'schema_version')::integer,
    d.body_text::jsonb -> 'payload' ->> 'door_open_s',
    r ->> 'probe',
    r ->> 'read_at',
    (r -> 'temp_c')::text,
    r ->> 'temp_c',
    r ->> 'temperature_c'
FROM events.raw_delivery AS d
CROSS JOIN LATERAL jsonb_array_elements(d.body_text::jsonb -> 'payload' -> 'readings')
    WITH ORDINALITY AS e (r, n)
ORDER BY d.ingest_id, e.n;
-- step: cast_n_a
SELECT (body_text::jsonb -> 'payload' -> 'readings' -> 0 ->> 'temp_c')::numeric
FROM events.raw_delivery
WHERE ingest_id = 8;
-- step: generated
SELECT event_id, schema_version FROM events.event ORDER BY event_id;
