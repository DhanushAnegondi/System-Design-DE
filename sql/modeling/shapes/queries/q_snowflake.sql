SELECT c.region, p.billing_period, sum(f.euros)::int AS euros
FROM shapes.fct_invoice AS f
INNER JOIN shapes.dim_account_snow AS a ON a.account_key = f.account_key
INNER JOIN shapes.dim_country AS c ON c.country = a.country
INNER JOIN shapes.dim_plan AS p ON p.plan = f.plan
GROUP BY c.region, p.billing_period
ORDER BY c.region, p.billing_period
