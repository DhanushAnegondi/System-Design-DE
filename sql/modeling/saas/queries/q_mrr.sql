-- Month-end MRR per account and month, with the inputs that priced it.
-- step: mrr
WITH app AS (
    SELECT account_durable_id, source_key AS app_id FROM saas.key_map WHERE source_system = 'app'
)
SELECT app.app_id, m.month_end_key, m.active_seats, m.mrr_eur, p.plan_code, p.seat_price_eur,
    m.account_key
FROM saas.fct_mrr_month AS m
INNER JOIN app ON m.account_durable_id = app.account_durable_id
INNER JOIN saas.dim_plan AS p ON m.plan_key = p.plan_key
ORDER BY app.app_id, m.month_end_key;
