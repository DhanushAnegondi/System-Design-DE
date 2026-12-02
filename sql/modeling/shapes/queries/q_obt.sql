SELECT region, billing_period, sum(euros)::int AS euros
FROM shapes.obt_invoice
GROUP BY region, billing_period
ORDER BY region, billing_period
