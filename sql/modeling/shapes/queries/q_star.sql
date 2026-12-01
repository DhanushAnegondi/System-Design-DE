SELECT a.region, p.billing_period, sum(f.euros)::int AS euros
FROM shapes.fct_invoice AS f
INNER JOIN shapes.dim_account AS a ON a.account_key = f.account_key
INNER JOIN shapes.dim_plan AS p ON p.plan = f.plan
GROUP BY a.region, p.billing_period
ORDER BY a.region, p.billing_period
