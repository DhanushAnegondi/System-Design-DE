-- Wrong: a sum over month ends is not monthly recurring revenue.
-- step: mrr_sum_wrong
WITH app AS (
    SELECT account_durable_id, source_key AS app_id FROM saas.key_map WHERE source_system = 'app'
)
SELECT app.app_id, sum(m.mrr_eur) AS summed_over_months
FROM saas.fct_mrr_month AS m
INNER JOIN app ON m.account_durable_id = app.account_durable_id
GROUP BY app.app_id ORDER BY app.app_id;
