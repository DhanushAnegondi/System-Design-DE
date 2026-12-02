-- step: stored_runs
SELECT
    run_no,
    input_hash,
    status
FROM merge.merge_run
WHERE batch_id = %s;

-- step: outcomes
SELECT
    input_no,
    outcome
FROM merge.run_outcome
WHERE run_no = %s
ORDER BY input_no;

-- step: input_table
CREATE TEMPORARY TABLE batch_input (
    input_no integer,
    store_id text,
    product text,
    op text,
    qty integer,
    source_version integer
);

-- step: input
INSERT INTO batch_input
VALUES (%s, %s, %s, %s, %s, %s);

-- step: tied_versions
-- Every (store, product, version) group, below the highest version too.
SELECT
    store_id,
    product,
    source_version
FROM batch_input
GROUP BY store_id, product, source_version
HAVING count(DISTINCT (op, qty)) > 1;

-- step: choose
CREATE TEMPORARY TABLE chosen AS
SELECT DISTINCT ON (store_id, product) *
FROM batch_input
ORDER BY store_id, product, source_version DESC, input_no;

-- step: new_run
INSERT INTO merge.merge_run (batch_id, input_hash, status)
VALUES (%s, %s, 'applied')
RETURNING run_no;

-- step: classify
INSERT INTO merge.run_outcome (run_no, input_no, outcome)
SELECT
    %s AS run_no,
    b.input_no,
    CASE
        WHEN b.input_no <> c.input_no AND b.source_version = c.source_version
            THEN 'duplicate_in_batch'
        WHEN b.input_no <> c.input_no THEN 'superseded_in_batch'
        WHEN t.store_id IS NULL OR c.source_version > t.source_version THEN 'applied'
        WHEN c.source_version < t.source_version THEN 'stale'
        WHEN
            c.op = CASE WHEN t.deleted THEN 'delete' ELSE 'upsert' END
            AND c.qty IS NOT DISTINCT FROM t.qty
            THEN 'duplicate'
        ELSE 'conflict'
    END AS outcome
FROM batch_input AS b
INNER JOIN chosen AS c ON b.store_id = c.store_id AND b.product = c.product
LEFT JOIN merge.stock_current AS t ON b.store_id = t.store_id AND b.product = t.product;

-- step: before_images
INSERT INTO merge.merge_before
SELECT
    o.run_no,
    c.store_id,
    c.product,
    t.store_id IS NOT NULL AS existed,
    t.qty,
    t.source_version,
    t.deleted
FROM chosen AS c
INNER JOIN merge.run_outcome AS o ON c.input_no = o.input_no
LEFT JOIN merge.stock_current AS t ON c.store_id = t.store_id AND c.product = t.product
WHERE o.run_no = %s AND o.outcome = 'applied';

-- step: merge
MERGE INTO merge.stock_current AS t
USING chosen AS s
ON t.store_id = s.store_id AND t.product = s.product
WHEN MATCHED AND s.source_version > t.source_version THEN
    UPDATE SET qty = s.qty, source_version = s.source_version, deleted = (s.op = 'delete')
WHEN NOT MATCHED THEN
    INSERT (store_id, product, qty, source_version, deleted)
    VALUES (s.store_id, s.product, s.qty, s.source_version, s.op = 'delete');

-- step: cleanup
DROP TABLE batch_input, chosen;
