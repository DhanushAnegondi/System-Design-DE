-- step: status
SELECT status
FROM merge.merge_run
WHERE run_no = %(run)s
FOR UPDATE;

-- step: later_applied
SELECT count(*)
FROM merge.merge_run
WHERE run_no > %(run)s AND status = 'applied';

-- step: restore
UPDATE merge.stock_current AS t
SET qty = b.qty, source_version = b.source_version, deleted = b.deleted
FROM merge.merge_before AS b
WHERE b.run_no = %(run)s AND b.existed AND t.store_id = b.store_id AND t.product = b.product;

-- step: remove_created
DELETE FROM merge.stock_current AS t
USING merge.merge_before AS b
WHERE b.run_no = %(run)s AND NOT b.existed AND t.store_id = b.store_id AND t.product = b.product;

-- step: mark_undone
UPDATE merge.merge_run
SET status = 'undone'
WHERE run_no = %(run)s;
