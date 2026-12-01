-- One PostgreSQL stands for source and copy; the job uses separate connections.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DROP SCHEMA IF EXISTS p02_src CASCADE;
-- The role's grants go with the schema, so the role can be dropped after it.
DROP SCHEMA IF EXISTS p02_tgt CASCADE;
DROP ROLE IF EXISTS p02_analyst;
CREATE SCHEMA p02_src;
CREATE SCHEMA p02_tgt;

CREATE TABLE p02_src.riders (
    rider_id text PRIMARY KEY,
    full_name text NOT NULL,
    email text,
    phone text,
    birth_date date,
    home_zone text NOT NULL
);
CREATE TABLE p02_src.tickets (
    ticket_id text PRIMARY KEY,
    email text,
    topic text NOT NULL
);

-- Made-up riders. u01 to u03 and the tickets are the page's practice values.
INSERT INTO p02_src.riders VALUES
    ('u01', 'Asha Rao', 'asha@example.com', '555-0101', '1990-03-14', 'north'),
    ('u02', 'Ben Ode', 'Ben@Example.com', '555-0102', '1985-07-02', 'east'),
    ('u03', 'Chen Wu', 'chen@example.com', NULL, '1998-11-23', 'south'),
    ('u04', 'Dana Kim', 'dana@example.com', '555-0104', '1979-01-30', 'west'),
    ('u05', 'Emil Berg', 'emil@example.com', '555-0105', '2001-05-09', 'north'),
    ('u06', 'Fay Lund', 'fay@example.com', '555-0106', '1993-09-17', 'east');
INSERT INTO p02_src.tickets VALUES
    ('t1', 'ben@example.com', 'refund'),
    ('t2', 'asha@example.com', 'lock stuck'),
    ('t3', 'asha@example.com', 'billing'),
    ('t4', 'nobody@example.com', 'refund');

CREATE TABLE p02_tgt.riders_asis (LIKE p02_src.riders INCLUDING ALL);
CREATE TABLE p02_tgt.riders_masked (
    rider_id text PRIMARY KEY,
    email_token text,
    phone_last2 text,
    birth_year integer,
    home_zone text NOT NULL
);
CREATE TABLE p02_tgt.tickets_masked (
    ticket_id text PRIMARY KEY,
    email_token text,
    topic text NOT NULL
);

-- Mask at read: the view is read with its owner's permissions.
CREATE VIEW p02_tgt.riders_view AS
SELECT rider_id, split_part(email, '@', 2) AS email_domain, right(phone, 2) AS phone_last2,
    extract(year FROM birth_date)::integer AS birth_year, home_zone
FROM p02_tgt.riders_asis;
CREATE ROLE p02_analyst;
GRANT USAGE ON SCHEMA p02_tgt TO p02_analyst;
GRANT SELECT ON p02_tgt.riders_view TO p02_analyst;
