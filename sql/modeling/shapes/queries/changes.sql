-- step: correct_star
UPDATE shapes.dim_account SET region = 'DACH' WHERE country = 'DE'
-- step: correct_snowflake
UPDATE shapes.dim_country SET region = 'DACH' WHERE country = 'DE'
-- step: correct_obt
UPDATE shapes.obt_invoice SET region = 'DACH' WHERE country = 'DE'
-- step: close_old_version
UPDATE shapes.dim_account SET is_current = false WHERE account_key = 1
-- step: add_new_version
INSERT INTO shapes.dim_account VALUES (5, 'A1', 'US', 'AMER', 10, true)
-- step: add_fact
INSERT INTO shapes.fct_invoice VALUES ('i8', 5, 'team', 40)
-- step: add_obt_row
INSERT INTO shapes.obt_invoice
VALUES ('i8', 5, 'A1', 'US', 'AMER', 10, 'team', 'monthly', 40)
-- step: obt_old_rows
SELECT * FROM shapes.obt_invoice WHERE invoice_id <> 'i8' ORDER BY invoice_id
-- step: at_time
SELECT a.region, sum(f.euros)::int AS euros
FROM shapes.fct_invoice AS f
INNER JOIN shapes.dim_account AS a ON a.account_key = f.account_key
GROUP BY a.region ORDER BY a.region
-- step: today
SELECT cur.region, sum(f.euros)::int AS euros
FROM shapes.fct_invoice AS f
INNER JOIN shapes.dim_account AS a ON a.account_key = f.account_key
INNER JOIN shapes.dim_account AS cur ON cur.account_id = a.account_id AND cur.is_current
GROUP BY cur.region ORDER BY cur.region
-- step: wide_query_at_time
SELECT region, sum(euros)::int AS euros FROM shapes.wide_at_time GROUP BY region ORDER BY region
-- step: wide_query_today
SELECT region, sum(euros)::int AS euros FROM shapes.wide_today GROUP BY region ORDER BY region
-- step: obt_by_region
SELECT region, sum(euros)::int AS euros FROM shapes.obt_invoice GROUP BY region ORDER BY region
-- step: obt_joined_to_current_account
SELECT cur.region, sum(o.euros)::int AS euros
FROM shapes.obt_invoice AS o
INNER JOIN shapes.dim_account AS cur ON cur.account_id = o.account_id AND cur.is_current
GROUP BY cur.region ORDER BY cur.region
-- step: obt_rewrite_for_today
UPDATE shapes.obt_invoice AS o SET country = cur.country, region = cur.region
FROM shapes.dim_account AS cur
WHERE
    cur.account_id = o.account_id AND cur.is_current
    AND (o.country, o.region) IS DISTINCT FROM (cur.country, cur.region)
-- step: seats_one_big_table
SELECT sum(seats)::int FROM shapes.obt_invoice
-- step: seats_one_row_per_account
SELECT sum(seats)::int FROM shapes.dim_account WHERE is_current
