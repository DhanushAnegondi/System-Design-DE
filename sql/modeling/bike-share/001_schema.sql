-- U1 city bike-share. Table comments hold the grain, column comments the SCD type.
-- SCD2 rows are valid over [valid_from, valid_to).
DROP SCHEMA IF EXISTS bikeshare CASCADE;
CREATE SCHEMA bikeshare;
SET search_path TO bikeshare;

CREATE TABLE dim_date (
    date_key integer PRIMARY KEY,
    full_date date NOT NULL UNIQUE,
    day_name text NOT NULL,
    is_weekend boolean NOT NULL
);

CREATE TABLE dim_station (
    station_key integer PRIMARY KEY,
    station_id text NOT NULL,
    station_name text NOT NULL,
    capacity integer NOT NULL CHECK (capacity > 0),
    zone_name text NOT NULL,
    depot_name text NOT NULL,
    valid_from timestamp NOT NULL,
    valid_to timestamp NOT NULL CHECK (valid_to > valid_from),
    is_current boolean NOT NULL,
    UNIQUE (station_id, valid_from)
);
CREATE UNIQUE INDEX dim_station_one_current ON dim_station (station_id) WHERE is_current;

CREATE TABLE dim_member (
    member_key integer PRIMARY KEY,
    member_id text NOT NULL,
    signup_date date NOT NULL,
    plan text NOT NULL CHECK (plan IN ('casual', 'monthly', 'annual')),
    valid_from timestamp NOT NULL,
    valid_to timestamp NOT NULL CHECK (valid_to > valid_from),
    is_current boolean NOT NULL,
    UNIQUE (member_id, valid_from)
);
CREATE UNIQUE INDEX dim_member_one_current ON dim_member (member_id) WHERE is_current;

CREATE TABLE dim_bike (
    bike_key integer PRIMARY KEY,
    bike_id text NOT NULL UNIQUE,
    bike_type text NOT NULL CHECK (bike_type IN ('classic', 'electric'))
);

CREATE TABLE dim_payment_method (
    payment_method_key integer PRIMARY KEY,
    method_code text NOT NULL UNIQUE,
    method_name text NOT NULL
);

CREATE TABLE fct_ride (
    ride_id text PRIMARY KEY,
    start_date_key integer NOT NULL REFERENCES dim_date,
    member_key integer NOT NULL REFERENCES dim_member,
    bike_key integer NOT NULL REFERENCES dim_bike,
    start_station_key integer NOT NULL REFERENCES dim_station,
    end_station_key integer NOT NULL REFERENCES dim_station,
    started_at timestamp NOT NULL,
    ended_at timestamp NOT NULL CHECK (ended_at > started_at),
    duration_min integer NOT NULL CHECK (duration_min > 0),
    fare_amount numeric(8, 2) NOT NULL CHECK (fare_amount >= 0),
    currency text NOT NULL CHECK (currency = 'EUR'),
    payment_method_key integer NOT NULL REFERENCES dim_payment_method
);

CREATE TABLE fct_bike_repair (
    repair_id text PRIMARY KEY,
    bike_key integer NOT NULL REFERENCES dim_bike,
    station_key integer NOT NULL REFERENCES dim_station,
    reported_at timestamp NOT NULL,
    picked_up_at timestamp CHECK (picked_up_at >= reported_at),
    repaired_at timestamp CHECK (repaired_at >= picked_up_at),
    returned_at timestamp CHECK (returned_at >= repaired_at)
);

CREATE TABLE fct_charge (
    charge_id text PRIMARY KEY,
    member_key integer NOT NULL REFERENCES dim_member,
    charge_date_key integer NOT NULL REFERENCES dim_date,
    payment_method_key integer NOT NULL REFERENCES dim_payment_method,
    amount_eur numeric(8, 2) NOT NULL CHECK (amount_eur > 0),
    refunded_eur numeric(8, 2) CHECK (refunded_eur > 0 AND refunded_eur <= amount_eur)
);

CREATE TABLE dim_part (
    part_key integer PRIMARY KEY,
    part_code text NOT NULL UNIQUE,
    part_name text NOT NULL,
    category_name text NOT NULL,
    check_every_days integer NOT NULL CHECK (check_every_days > 0),
    unit_cost_eur numeric(8, 2) NOT NULL CHECK (unit_cost_eur > 0)
);

CREATE TABLE fct_part_used (
    part_use_id text PRIMARY KEY,
    repair_id text NOT NULL,
    bike_key integer NOT NULL REFERENCES dim_bike,
    part_key integer NOT NULL REFERENCES dim_part,
    used_date_key integer NOT NULL REFERENCES dim_date,
    quantity integer NOT NULL CHECK (quantity > 0),
    cost_eur numeric(8, 2) NOT NULL CHECK (cost_eur > 0),
    UNIQUE (repair_id, part_key)
);

CREATE TABLE fct_station_day (
    date_key integer NOT NULL REFERENCES dim_date,
    station_key integer NOT NULL REFERENCES dim_station,
    bikes_available integer NOT NULL CHECK (bikes_available >= 0),
    PRIMARY KEY (date_key, station_key)
);

COMMENT ON TABLE dim_date IS 'One row per calendar day.';
COMMENT ON TABLE dim_station IS 'One row per version of a station.';
COMMENT ON TABLE dim_member IS 'One row per version of a member.';
COMMENT ON TABLE dim_bike IS 'One row per bike.';
COMMENT ON TABLE dim_payment_method IS 'One row per way of paying.';
COMMENT ON TABLE dim_part IS 'One row per spare part.';
COMMENT ON TABLE fct_charge IS 'One row per plan fee charged to a member.';
COMMENT ON TABLE fct_part_used IS 'One row per part fitted in a repair.';
COMMENT ON TABLE fct_station_day IS 'One row per station per night, counted at midnight.';
COMMENT ON TABLE fct_ride IS 'One row per completed ride, dated by its start time.';
COMMENT ON TABLE fct_bike_repair IS
'One row per repair, from its report time, updated as each milestone is reached.';
COMMENT ON COLUMN dim_station.station_name IS 'SCD 1';
COMMENT ON COLUMN dim_station.capacity IS 'SCD 2';
COMMENT ON COLUMN dim_member.signup_date IS 'SCD 0';
COMMENT ON COLUMN dim_member.plan IS 'SCD 2';
COMMENT ON COLUMN dim_bike.bike_type IS 'SCD 0';
COMMENT ON COLUMN dim_station.zone_name IS 'SCD 1';
COMMENT ON COLUMN dim_station.depot_name IS 'SCD 1';
COMMENT ON COLUMN dim_part.part_name IS 'SCD 1';
COMMENT ON COLUMN dim_part.unit_cost_eur IS 'SCD 1';
COMMENT ON COLUMN dim_date.full_date IS 'NK';
COMMENT ON COLUMN dim_station.station_id IS 'NK';
COMMENT ON COLUMN dim_member.member_id IS 'NK';
COMMENT ON COLUMN dim_bike.bike_id IS 'NK';
COMMENT ON COLUMN dim_payment_method.method_code IS 'NK';
COMMENT ON COLUMN dim_part.part_code IS 'NK';
COMMENT ON COLUMN fct_part_used.repair_id IS 'DD';
