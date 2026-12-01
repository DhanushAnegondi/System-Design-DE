-- M3: what the two source systems and their change feeds hold. All times are UTC.
-- Opening plan, opening seats (at 2026-07-01) and plan prices are fixed fixture inputs.
DROP SCHEMA IF EXISTS saas CASCADE;
CREATE SCHEMA saas;
SET search_path TO saas;

CREATE TABLE dim_plan (
    plan_key integer PRIMARY KEY,
    plan_code text NOT NULL UNIQUE,
    billing_period text NOT NULL CHECK (billing_period IN ('monthly', 'annual')),
    seat_price_eur numeric(8, 2) NOT NULL CHECK (seat_price_eur > 0)
);
CREATE TABLE app_account (
    account_id text PRIMARY KEY,
    name text NOT NULL,
    domain text,
    opening_plan_code text NOT NULL REFERENCES dim_plan (plan_code),
    opening_seats integer NOT NULL CHECK (opening_seats >= 0)
);
CREATE TABLE billing_customer (
    customer_no text PRIMARY KEY,
    name text NOT NULL,
    domain text
);
CREATE TABLE approved_match (
    app_id text NOT NULL UNIQUE,
    customer_no text NOT NULL UNIQUE
);
CREATE TABLE src_profile (
    batch_id text NOT NULL,
    source_system text NOT NULL,
    source_key text NOT NULL,
    source_revision integer NOT NULL,
    effective_at timestamp NOT NULL,
    name text,
    domain text,
    country text,
    PRIMARY KEY (batch_id, source_system, source_key)
);
CREATE TABLE src_plan_change (
    change_id text PRIMARY KEY,
    account_id text NOT NULL,
    changed_at timestamp NOT NULL,
    previous_plan_code text NOT NULL,
    new_plan_code text NOT NULL
);
CREATE TABLE src_seat_change (
    change_id text PRIMARY KEY,
    account_id text NOT NULL,
    changed_at timestamp NOT NULL,
    seats_delta integer NOT NULL
);
CREATE TABLE src_invoice (
    invoice_no text PRIMARY KEY,
    batch_id text NOT NULL,
    customer_no text,
    plan_code text NOT NULL,
    amount_eur numeric(10, 2) NOT NULL,
    issued_at timestamp NOT NULL
);
