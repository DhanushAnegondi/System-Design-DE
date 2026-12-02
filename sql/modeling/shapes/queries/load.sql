-- All three layouts from the same source rows, so they cannot drift.
TRUNCATE shapes.fct_invoice, shapes.dim_plan, shapes.dim_account, shapes.dim_account_snow,
    shapes.dim_country, shapes.obt_invoice;

INSERT INTO shapes.fct_invoice SELECT * FROM shapes.src_invoice;
INSERT INTO shapes.dim_plan SELECT * FROM shapes.src_plan;
INSERT INTO shapes.dim_country SELECT * FROM shapes.src_country;
INSERT INTO shapes.dim_account_snow SELECT * FROM shapes.src_account;

INSERT INTO shapes.dim_account
SELECT a.account_key, a.account_id, a.country, c.region, a.seats, a.is_current
FROM shapes.src_account AS a
INNER JOIN shapes.src_country AS c ON c.country = a.country;

INSERT INTO shapes.obt_invoice
SELECT
    i.invoice_id, a.account_key, a.account_id, a.country, c.region, a.seats,
    p.plan, p.billing_period, i.euros
FROM shapes.src_invoice AS i
INNER JOIN shapes.src_account AS a ON a.account_key = i.account_key
INNER JOIN shapes.src_country AS c ON c.country = a.country
INNER JOIN shapes.src_plan AS p ON p.plan = i.plan;
