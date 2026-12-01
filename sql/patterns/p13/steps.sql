-- step: seen
SELECT 1 FROM envelope.outcome
WHERE src_topic = %(topic)s AND src_partition = %(partition)s AND src_offset = %(offset)s
-- step: insert_payment
INSERT INTO envelope.payment
(event_id, ride_id, amount_cents, producer, schema_version, src_topic, src_partition, src_offset)
VALUES (
    %(event_id)s, %(ride_id)s, %(amount_cents)s, %(producer)s, %(schema_version)s,
    %(topic)s, %(partition)s, %(offset)s
)
ON CONFLICT (event_id) DO NOTHING
RETURNING event_id
-- step: read_payment
SELECT ride_id, amount_cents FROM envelope.payment WHERE event_id = %(event_id)s
-- step: record_outcome
INSERT INTO envelope.outcome (src_topic, src_partition, src_offset, outcome, reason)
VALUES (%(topic)s, %(partition)s, %(offset)s, %(outcome)s, %(reason)s)
-- step: append
INSERT INTO envelope.payment_appended
(event_id, ride_id, amount_cents, producer, schema_version, src_topic, src_partition, src_offset)
VALUES (
    %(event_id)s, %(ride_id)s, %(amount_cents)s, %(producer)s, %(schema_version)s,
    %(topic)s, %(partition)s, %(offset)s
)
-- step: payment_rows
SELECT event_id, ride_id, amount_cents, producer, schema_version, src_offset
FROM envelope.payment
ORDER BY event_id
-- step: outcome_rows
SELECT src_offset, outcome, reason FROM envelope.outcome
WHERE src_topic = %(topic)s
ORDER BY src_offset
-- step: total
SELECT coalesce(sum(amount_cents), 0)::int FROM envelope.payment
-- step: by_producer
SELECT event_id FROM envelope.payment WHERE producer = %(producer)s ORDER BY event_id
-- step: empty_producer
SELECT count(*) FROM envelope.payment WHERE producer IS NULL
-- step: appended_totals
SELECT count(*), coalesce(sum(amount_cents), 0)::int FROM envelope.payment_appended
-- step: resent_rows
SELECT src_offset, event_id, ride_id, amount_cents, producer, ingested_at::text
FROM envelope.payment_appended
WHERE event_id = %(event_id)s
ORDER BY src_offset
-- step: resent_distinct
SELECT
    count(DISTINCT (ride_id, amount_cents, ingested_at)),
    count(DISTINCT (ride_id, amount_cents))
FROM envelope.payment_appended
WHERE event_id = %(event_id)s
-- step: row_counts
SELECT
    (SELECT count(*) FROM envelope.payment),
    (SELECT count(*) FROM envelope.outcome)
