DROP SCHEMA IF EXISTS p11 CASCADE;
-- The role's grants go with the schema, so the role can be dropped after it.
DROP ROLE IF EXISTS p11_reader;
CREATE SCHEMA p11;

-- One table per version; cents per minute per made-up zone. v1 and v2 are the practice values.
CREATE TABLE p11.rates_v1 (zone text PRIMARY KEY, cents_per_minute int NOT NULL);
INSERT INTO p11.rates_v1 VALUES ('north', 20), ('south', 15), ('east', 18);

CREATE TABLE p11.release (
    name text PRIMARY KEY,
    live_version int NOT NULL,
    highest_version int NOT NULL
);
INSERT INTO p11.release VALUES ('current_rates', 1, 1);

CREATE VIEW p11.current_rates AS SELECT zone, cents_per_minute FROM p11.rates_v1;

CREATE ROLE p11_reader;
GRANT USAGE ON SCHEMA p11 TO p11_reader;
GRANT SELECT ON p11.current_rates TO p11_reader;
