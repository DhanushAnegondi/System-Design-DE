-- Batches whose input attempts do not each have exactly one outcome.
-- step: reconcile
SELECT b.batch_id, b.input_count, count(o.input_no) AS outcomes
FROM saas.load_batch AS b LEFT JOIN saas.load_outcome AS o ON b.batch_id = o.batch_id
GROUP BY b.batch_id HAVING b.input_count <> count(o.input_no);
