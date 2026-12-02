-- M3: dimensions of date, the four facts, and the month-end MRR build.
-- A column comment "role: x" names the part a dimension plays in a fact.
-- step: create
CREATE TABLE saas.dim_date (
    date_key integer PRIMARY KEY,
    full_date date NOT NULL UNIQUE
);
INSERT INTO saas.dim_date
SELECT to_char(d, 'YYYYMMDD')::integer, d::date
FROM generate_series(date '2026-07-01', date '2026-09-30', interval '1 day') AS d;

CREATE TABLE saas.fct_plan_change (
    change_id text PRIMARY KEY,
    date_key integer NOT NULL REFERENCES saas.dim_date,
    account_key integer NOT NULL REFERENCES saas.dim_account,
    previous_plan_key integer NOT NULL REFERENCES saas.dim_plan,
    new_plan_key integer NOT NULL REFERENCES saas.dim_plan,
    changed_at timestamp NOT NULL,
    source_key text,
    source_hash text NOT NULL
);
CREATE TABLE saas.fct_seat_change (
    change_id text PRIMARY KEY,
    date_key integer NOT NULL REFERENCES saas.dim_date,
    account_key integer NOT NULL REFERENCES saas.dim_account,
    seats_delta integer NOT NULL,
    changed_at timestamp NOT NULL,
    source_key text,
    source_hash text NOT NULL
);
CREATE TABLE saas.fct_invoice (
    invoice_no text PRIMARY KEY,
    date_key integer NOT NULL REFERENCES saas.dim_date,
    month_end_key integer NOT NULL REFERENCES saas.dim_date,
    account_key integer NOT NULL REFERENCES saas.dim_account,
    plan_key integer NOT NULL REFERENCES saas.dim_plan,
    amount_eur numeric(10, 2) NOT NULL,
    issued_at timestamp NOT NULL,
    source_key text,
    source_hash text NOT NULL
);
CREATE TABLE saas.fct_mrr_month (
    account_durable_id integer REFERENCES saas.account_registry,
    month_end_key integer REFERENCES saas.dim_date,
    account_key integer NOT NULL REFERENCES saas.dim_account,
    plan_key integer NOT NULL REFERENCES saas.dim_plan,
    active_seats integer NOT NULL CHECK (active_seats >= 0),
    mrr_eur numeric(10, 2) NOT NULL,
    PRIMARY KEY (account_durable_id, month_end_key)
);
COMMENT ON COLUMN saas.fct_plan_change.date_key IS 'role: date';
COMMENT ON COLUMN saas.fct_plan_change.account_key IS 'role: account';
COMMENT ON COLUMN saas.fct_plan_change.previous_plan_key IS 'role: previous_plan';
COMMENT ON COLUMN saas.fct_plan_change.new_plan_key IS 'role: new_plan';
COMMENT ON COLUMN saas.fct_seat_change.date_key IS 'role: date';
COMMENT ON COLUMN saas.fct_seat_change.account_key IS 'role: account';
COMMENT ON COLUMN saas.fct_invoice.date_key IS 'role: date';
COMMENT ON COLUMN saas.fct_invoice.month_end_key IS 'role: month_end';
COMMENT ON COLUMN saas.fct_invoice.account_key IS 'role: account';
COMMENT ON COLUMN saas.fct_invoice.plan_key IS 'role: plan';
COMMENT ON COLUMN saas.fct_mrr_month.month_end_key IS 'role: month_end';
COMMENT ON COLUMN saas.fct_mrr_month.account_key IS 'role: account';
COMMENT ON COLUMN saas.fct_mrr_month.plan_key IS 'role: plan';
-- step: mrr
-- One month: %(next)s is the first instant of the following month (UTC). Opening seats and plan,
-- then every change from July up to but excluding %(next)s; the last plan change wins, ties by
-- change ID. The account version is the one covering the instant just before %(next)s.
-- round() on numeric takes ties away from zero.
WITH seats AS (
    SELECT a.account_id, a.opening_seats + coalesce(sum(s.seats_delta), 0)::integer AS seats
    FROM saas.app_account AS a
    LEFT JOIN saas.fct_seat_change AS s
        ON a.account_id = s.source_key AND s.changed_at < %(next)s
    GROUP BY a.account_id, a.opening_seats
),
plan AS (
    SELECT a.account_id, coalesce(
        (SELECT c.new_plan_key FROM saas.fct_plan_change AS c
         WHERE c.source_key = a.account_id AND c.changed_at < %(next)s
         ORDER BY c.changed_at DESC, c.change_id DESC LIMIT 1),
        (SELECT p.plan_key FROM saas.dim_plan AS p WHERE p.plan_code = a.opening_plan_code)
    ) AS plan_key
    FROM saas.app_account AS a
)
SELECT k.account_durable_id, %(month_end_key)s::integer, d.account_key, p.plan_key, s.seats,
    round(CASE p.billing_period
        WHEN 'annual' THEN s.seats * p.seat_price_eur / 12
        ELSE s.seats * p.seat_price_eur
    END, 2)
FROM seats AS s
INNER JOIN plan AS pl ON s.account_id = pl.account_id
INNER JOIN saas.dim_plan AS p ON pl.plan_key = p.plan_key
INNER JOIN saas.key_map AS k ON k.source_system = 'app' AND k.source_key = s.account_id
LEFT JOIN saas.dim_account AS d
    ON k.account_durable_id = d.account_durable_id
    AND d.valid_from < %(next)s AND d.valid_to >= %(next)s
ORDER BY k.account_durable_id;
