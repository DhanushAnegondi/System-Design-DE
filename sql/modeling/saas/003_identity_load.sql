-- M3: identity tables and the statements of the identity load (src/sdde/saas.py runs them,
-- one batch = one transaction, one loader).
-- step: create
CREATE TABLE saas.account_registry (
    account_durable_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);
CREATE TABLE saas.key_map (
    source_system text,
    source_key text,
    account_durable_id integer NOT NULL REFERENCES saas.account_registry,
    source_revision integer NOT NULL,
    row_hash text NOT NULL,
    deleted_at timestamp,
    PRIMARY KEY (source_system, source_key)
);
CREATE TABLE saas.match_review (
    source_system text,
    source_key text,
    reason text,
    PRIMARY KEY (source_system, source_key, reason)
);
CREATE TABLE saas.load_batch (
    batch_id text PRIMARY KEY,
    payload_hash text NOT NULL,
    input_count integer NOT NULL
);
CREATE TABLE saas.load_outcome (
    batch_id text REFERENCES saas.load_batch,
    input_no integer,
    source_table text NOT NULL,
    source_id text NOT NULL,
    outcome text NOT NULL,
    payload text NOT NULL,
    PRIMARY KEY (batch_id, input_no)
);
CREATE TABLE saas.held_input (
    source_system text,
    source_key text,
    source_revision integer,
    row_hash text,
    payload text NOT NULL,
    reason text NOT NULL,
    PRIMARY KEY (source_system, source_key, source_revision, row_hash)
);
-- step: new_batch
INSERT INTO saas.load_batch VALUES (%s, %s, %s) ON CONFLICT (batch_id) DO NOTHING
RETURNING batch_id;
-- step: batch_hash
SELECT payload_hash FROM saas.load_batch WHERE batch_id = %s;
-- step: outcomes
SELECT input_no, source_id, outcome FROM saas.load_outcome WHERE batch_id = %s ORDER BY input_no;
-- step: outcome
INSERT INTO saas.load_outcome VALUES (%s, %s, %s, %s, %s, %s);
-- step: mapped
SELECT account_durable_id, source_revision, row_hash, deleted_at FROM saas.key_map
WHERE source_system = %s AND source_key = %s;
-- step: partner
-- The account ID of the approved partner record, if that record is mapped.
SELECT k.account_durable_id, k.deleted_at
FROM saas.approved_match AS a
INNER JOIN saas.key_map AS k
    ON (k.source_system = 'billing' AND k.source_key = a.customer_no AND %(system)s = 'app'
        AND a.app_id = %(key)s)
    OR (k.source_system = 'app' AND k.source_key = a.app_id AND %(system)s = 'billing'
        AND a.customer_no = %(key)s);
-- step: new_account
INSERT INTO saas.account_registry DEFAULT VALUES RETURNING account_durable_id;
-- step: map
INSERT INTO saas.key_map VALUES (%s, %s, %s, %s, %s, NULL)
ON CONFLICT (source_system, source_key) DO NOTHING;
-- step: advance
UPDATE saas.key_map SET source_revision = %s, row_hash = %s, deleted_at = %s
WHERE source_system = %s AND source_key = %s;
-- step: hold
INSERT INTO saas.held_input VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING;
-- step: review
-- Only records with no approved match. A shared domain suggests a pair; it never links one.
WITH mine AS (
    SELECT domain FROM saas.app_account
    WHERE %(system)s = 'app' AND account_id = %(key)s
        AND account_id NOT IN (SELECT app_id FROM saas.approved_match)
    UNION ALL
    SELECT domain FROM saas.billing_customer
    WHERE %(system)s = 'billing' AND customer_no = %(key)s
        AND customer_no NOT IN (SELECT customer_no FROM saas.approved_match)
),
others AS (
    SELECT domain FROM saas.billing_customer
    WHERE %(system)s = 'app' AND customer_no NOT IN (SELECT customer_no FROM saas.approved_match)
    UNION ALL
    SELECT domain FROM saas.app_account
    WHERE %(system)s = 'billing' AND account_id NOT IN (SELECT app_id FROM saas.approved_match)
)
INSERT INTO saas.match_review
SELECT %(system)s, %(key)s,
    CASE
        WHEN domain IS NULL THEN 'no_domain'
        WHEN domain = 'mail.example' THEN 'shared_mail_domain'
        ELSE 'domain_candidate'
    END
FROM mine
WHERE domain IS NULL OR domain IN (SELECT o.domain FROM others AS o)
ON CONFLICT DO NOTHING;
