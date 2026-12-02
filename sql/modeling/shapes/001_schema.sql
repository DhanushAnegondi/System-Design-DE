-- M5: one set of source rows, loaded into a star, a snowflake shape and one big table.
DROP SCHEMA IF EXISTS shapes CASCADE;
CREATE SCHEMA shapes;

CREATE TABLE shapes.src_country (country text PRIMARY KEY, region text NOT NULL);
CREATE TABLE shapes.src_plan (plan text PRIMARY KEY, billing_period text NOT NULL);
CREATE TABLE shapes.src_account (
    account_key int PRIMARY KEY,
    account_id text NOT NULL,
    country text NOT NULL,
    seats int NOT NULL,
    is_current boolean NOT NULL
);
CREATE TABLE shapes.src_invoice (
    invoice_id text PRIMARY KEY,
    account_key int NOT NULL,
    plan text NOT NULL,
    euros int NOT NULL
);

-- Primary keys are the only indexes. Autovacuum is off so that the dead row versions an update
-- leaves stay until the capture runs VACUUM itself.
CREATE TABLE shapes.fct_invoice (
    invoice_id text PRIMARY KEY,
    account_key int NOT NULL,
    plan text NOT NULL,
    euros int NOT NULL
) WITH (autovacuum_enabled = false);
CREATE TABLE shapes.dim_plan (
    plan text PRIMARY KEY,
    billing_period text NOT NULL
) WITH (autovacuum_enabled = false);
CREATE TABLE shapes.dim_account (
    account_key int PRIMARY KEY,
    account_id text NOT NULL,
    country text NOT NULL,
    region text NOT NULL,
    seats int NOT NULL,
    is_current boolean NOT NULL
) WITH (autovacuum_enabled = false);
CREATE TABLE shapes.dim_account_snow (
    account_key int PRIMARY KEY,
    account_id text NOT NULL,
    country text NOT NULL,
    seats int NOT NULL,
    is_current boolean NOT NULL
) WITH (autovacuum_enabled = false);
CREATE TABLE shapes.dim_country (
    country text PRIMARY KEY,
    region text NOT NULL
) WITH (autovacuum_enabled = false);
CREATE TABLE shapes.obt_invoice (
    invoice_id text PRIMARY KEY,
    account_key int NOT NULL,
    account_id text NOT NULL,
    country text NOT NULL,
    region text NOT NULL,
    seats int NOT NULL,
    plan text NOT NULL,
    billing_period text NOT NULL,
    euros int NOT NULL
) WITH (autovacuum_enabled = false);

-- The two queries a derived wide table could be built from (a dynamic table in Snowflake).
CREATE VIEW shapes.wide_at_time AS
SELECT f.invoice_id, a.account_id, a.country, a.region, f.plan, f.euros
FROM shapes.fct_invoice AS f
INNER JOIN shapes.dim_account AS a ON a.account_key = f.account_key;

CREATE VIEW shapes.wide_today AS
SELECT f.invoice_id, cur.account_id, cur.country, cur.region, f.plan, f.euros
FROM shapes.fct_invoice AS f
INNER JOIN shapes.dim_account AS a ON a.account_key = f.account_key
INNER JOIN shapes.dim_account AS cur ON cur.account_id = a.account_id AND cur.is_current;
