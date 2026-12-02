-- Wrong: invoices joined to seat changes on account and month repeat both sides.
-- step: per_invoice
WITH joined AS (
    SELECT k.source_key AS app_id, i.invoice_no, i.amount_eur
    FROM saas.fct_invoice AS i
    INNER JOIN saas.dim_account AS a ON i.account_key = a.account_key
    INNER JOIN saas.key_map AS k
        ON a.account_durable_id = k.account_durable_id AND k.source_system = 'app'
    INNER JOIN saas.dim_account AS b ON a.account_durable_id = b.account_durable_id
    INNER JOIN saas.fct_seat_change AS s
        ON b.account_key = s.account_key AND s.date_key / 100 = i.date_key / 100
    WHERE k.source_key IN ('1004', '1005') AND i.date_key / 100 = 202607
)
SELECT app_id, invoice_no, count(*) AS joined_rows, sum(amount_eur) AS amount
FROM joined GROUP BY app_id, invoice_no ORDER BY invoice_no;
-- step: per_account
WITH joined AS (
    SELECT k.source_key AS app_id, i.invoice_no, i.amount_eur
    FROM saas.fct_invoice AS i
    INNER JOIN saas.dim_account AS a ON i.account_key = a.account_key
    INNER JOIN saas.key_map AS k
        ON a.account_durable_id = k.account_durable_id AND k.source_system = 'app'
    INNER JOIN saas.dim_account AS b ON a.account_durable_id = b.account_durable_id
    INNER JOIN saas.fct_seat_change AS s
        ON b.account_key = s.account_key AND s.date_key / 100 = i.date_key / 100
    WHERE k.source_key IN ('1004', '1005') AND i.date_key / 100 = 202607
)
SELECT app_id, count(*) AS joined_rows, sum(amount_eur) AS net
FROM joined GROUP BY app_id ORDER BY app_id;
