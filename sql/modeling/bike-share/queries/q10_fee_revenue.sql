-- question: What do plan fees bring in after refunds, for each payment method?
-- reader: Pricing manager, deciding which payment methods to keep.
SELECT
    p.method_name,
    count(*) AS charges,
    sum(c.amount_eur) AS billed_eur,
    sum(c.amount_eur - coalesce(c.refunded_eur, 0)) AS net_eur
FROM bikeshare.fct_charge AS c
INNER JOIN bikeshare.dim_payment_method AS p ON c.payment_method_key = p.payment_method_key
GROUP BY p.method_name
ORDER BY p.method_name;
