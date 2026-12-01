-- step: practice_rows
SELECT
    store_id,
    product,
    qty,
    source_version,
    deleted
FROM merge.stock_current
WHERE store_id IN ('S1', 'S2', 'S3')
ORDER BY store_id, product;

-- step: seeded_rows
SELECT
    store_id,
    product,
    qty,
    source_version,
    deleted
FROM merge.stock_current
WHERE store_id NOT IN ('S1', 'S2', 'S3')
ORDER BY store_id, product;

-- step: run_log
SELECT
    run_no,
    batch_id,
    status
FROM merge.merge_run
ORDER BY run_no;

-- step: record_counts
SELECT
    run_no,
    (SELECT count(*) FROM merge.run_outcome AS o WHERE o.run_no = r.run_no) AS outcomes,
    (SELECT count(*) FROM merge.merge_before AS b WHERE b.run_no = r.run_no) AS before_images,
    (
        SELECT count(*) FROM merge.run_outcome AS o
        WHERE o.run_no = r.run_no AND o.outcome = 'applied'
    ) AS applied
FROM merge.merge_run AS r
ORDER BY run_no;

-- step: two_updates_one_row
-- Raw MERGE, no dedupe: two candidates that both qualify to update one existing row.
MERGE INTO merge.stock_current AS t
USING (VALUES ('S1', 'milk', 9, 4), ('S1', 'milk', 10, 5))
    AS s (store_id, product, qty, source_version)
ON t.store_id = s.store_id AND t.product = s.product
WHEN MATCHED AND s.source_version > t.source_version THEN
    UPDATE SET qty = s.qty, source_version = s.source_version;

-- step: two_inserts_one_key
MERGE INTO merge.stock_current AS t
USING (VALUES ('S9', 'tea', 1, 1), ('S9', 'tea', 2, 2))
    AS s (store_id, product, qty, source_version)
ON t.store_id = s.store_id AND t.product = s.product
WHEN NOT MATCHED THEN
    INSERT (store_id, product, qty, source_version, deleted)
    VALUES (s.store_id, s.product, s.qty, s.source_version, FALSE);

-- step: remove_row
DELETE FROM merge.stock_current
WHERE store_id = 'S2' AND product = 'milk';
