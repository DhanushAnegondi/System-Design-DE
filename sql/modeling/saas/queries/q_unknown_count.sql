-- Facts on the Unknown row, per batch.
-- step: unknown_count
SELECT o.batch_id, count(*) AS unknown_facts
FROM saas.load_outcome AS o
INNER JOIN saas.fct_invoice AS f ON o.source_id = f.invoice_no
WHERE o.outcome = 'accepted' AND f.account_key = 0
GROUP BY o.batch_id ORDER BY o.batch_id;
