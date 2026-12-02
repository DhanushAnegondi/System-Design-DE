DROP SCHEMA IF EXISTS layout, plain, monthly, monthly_indexed CASCADE;
CREATE SCHEMA layout;
CREATE SCHEMA plain;
CREATE SCHEMA monthly;
CREATE SCHEMA monthly_indexed;

CREATE TABLE layout.dim_station (
    station_key int PRIMARY KEY,
    station_name text NOT NULL
);

CREATE TABLE layout.dim_member (
    member_key int PRIMARY KEY,
    plan text NOT NULL
);

CREATE TABLE layout.dim_date (
    date_key date PRIMARY KEY,
    month text NOT NULL
);

CREATE TABLE layout.ride (
    ride_id text NOT NULL,
    version int NOT NULL,
    member_key int NOT NULL REFERENCES layout.dim_member,
    station_key int NOT NULL REFERENCES layout.dim_station,
    date_key date NOT NULL REFERENCES layout.dim_date,
    started_at timestamp NOT NULL,
    fare numeric(8, 2) NOT NULL
);

-- Layout 1: one table, primary key on the ride ID alone.
CREATE TABLE plain.fct_ride (LIKE layout.ride, PRIMARY KEY (ride_id));

-- Layout 2: monthly range partitions. The primary key must include the partition key.
CREATE TABLE monthly.fct_ride (LIKE layout.ride, PRIMARY KEY (ride_id, started_at))
PARTITION BY RANGE (started_at);

-- Layout 3: the same, plus an index for member history.
CREATE TABLE monthly_indexed.fct_ride (LIKE layout.ride, PRIMARY KEY (ride_id, started_at))
PARTITION BY RANGE (started_at);

DO $$
DECLARE
    target text;
    first_day date;
BEGIN
    FOREACH target IN ARRAY ARRAY['monthly', 'monthly_indexed'] LOOP
        FOR month_number IN 1..12 LOOP
            first_day := make_date(2026, month_number, 1);
            EXECUTE format(
                'CREATE TABLE %I.fct_ride_%s PARTITION OF %I.fct_ride FOR VALUES FROM (%L) TO (%L)',
                target, to_char(first_day, 'YYYY_MM'), target,
                first_day, (first_day + interval '1 month')::date
            );
        END LOOP;
    END LOOP;
END
$$;

CREATE INDEX ON monthly_indexed.fct_ride (member_key, started_at);

-- The loader's key table: unpartitioned, so one ride ID has one row.
CREATE TABLE monthly.ride_key (
    ride_id text PRIMARY KEY,
    version int NOT NULL,
    is_deleted boolean NOT NULL
);
