-- Billed EUR per month-end active seat: total each process per account and month, then join.
-- Billed amount, not MRR. Invoices on the Unknown row have no account ID.
-- step: drill_across
WITH app AS (
    SELECT account_durable_id, source_key AS app_id FROM saas.key_map WHERE source_system = 'app'
),
billed AS (
    SELECT d.account_durable_id, f.month_end_key, sum(f.amount_eur) AS billed_eur
    FROM saas.fct_invoice AS f
    INNER JOIN saas.dim_account AS d ON f.account_key = d.account_key
    GROUP BY d.account_durable_id, f.month_end_key
),
seats AS (
    SELECT account_durable_id, month_end_key, active_seats FROM saas.fct_mrr_month
),
joined AS (
    SELECT coalesce(b.account_durable_id, s.account_durable_id) AS account_durable_id,
        coalesce(b.month_end_key, s.month_end_key) AS month_end_key,
        b.billed_eur, s.active_seats,
        CASE
            WHEN b.month_end_key IS NULL THEN 'seats_only'
            WHEN s.month_end_key IS NULL THEN 'billed_only'
            ELSE 'both'
        END AS status
    FROM billed AS b
    FULL JOIN seats AS s
        ON b.account_durable_id = s.account_durable_id AND b.month_end_key = s.month_end_key
)
SELECT app.app_id, j.month_end_key, j.billed_eur, j.active_seats, j.status,
    round(j.billed_eur / nullif(j.active_seats, 0), 2) AS billed_per_seat, j.account_durable_id
FROM joined AS j LEFT JOIN app ON j.account_durable_id = app.account_durable_id
ORDER BY app.app_id, j.month_end_key, j.billed_eur;
