-- P23 fixed input. Dropped and rebuilt before each case; runs as the administrator.
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT USAGE ON SCHEMA public TO PUBLIC;
DROP ROLE IF EXISTS
    rides_owner, ops_api, ana, view_only, loader, support, report, report_plain,
    member_of_bypass, bypass_group, restricted_only, zone_writer, ops_group, second_admin, deployer;

CREATE ROLE rides_owner NOLOGIN;
CREATE ROLE ops_api LOGIN;
CREATE ROLE ana LOGIN;
CREATE ROLE view_only LOGIN;
CREATE ROLE loader LOGIN;
CREATE ROLE support LOGIN;
CREATE ROLE report LOGIN BYPASSRLS;
CREATE ROLE report_plain LOGIN;
CREATE ROLE bypass_group NOLOGIN BYPASSRLS;
CREATE ROLE member_of_bypass LOGIN IN ROLE bypass_group;
CREATE ROLE restricted_only LOGIN;
CREATE ROLE zone_writer LOGIN;
CREATE ROLE ops_group NOLOGIN;
-- a deploy login in the owner role: it inherits the owner's bypass
CREATE ROLE deployer LOGIN;
-- a superuser without the BYPASSRLS attribute: it still bypasses every policy
CREATE ROLE second_admin NOLOGIN SUPERUSER;

CREATE TABLE rides (
    zone text NOT NULL,
    ride_id text NOT NULL,
    ride_day date NOT NULL,
    rider_email text NOT NULL,
    fare int NOT NULL,
    has_ticket boolean NOT NULL,
    PRIMARY KEY (zone, ride_id)
);
INSERT INTO rides VALUES
    ('z1', 'r1', '2026-03-01', 'a@example.com', 10, true),
    ('z1', 'r2', '2026-03-01', 'b@example.com', 20, false),
    ('z1', 'r3', '2026-03-01', 'c@example.com', 30, false),
    ('z2', 'r4', '2026-03-01', 'd@example.com', 40, true),
    ('z2', 'r5', '2026-03-01', 'e@example.com', 50, false);

CREATE TABLE staff_zone (staff text NOT NULL, zone text NOT NULL, PRIMARY KEY (staff, zone));
INSERT INTO staff_zone VALUES ('ana', 'z1');

CREATE TABLE ride_load (ride_day date NOT NULL, zone text NOT NULL, PRIMARY KEY (ride_day, zone));
CREATE TABLE zone_list (zone text PRIMARY KEY);
CREATE TABLE zone_day_total (
    zone text NOT NULL,
    ride_day date NOT NULL,
    rides int NOT NULL,
    complete boolean NOT NULL,
    PRIMARY KEY (zone, ride_day)
);
CREATE VIEW ride_list AS SELECT zone, ride_id, fare FROM rides;

ALTER TABLE rides OWNER TO rides_owner;
ALTER TABLE staff_zone OWNER TO rides_owner;
ALTER TABLE ride_load OWNER TO rides_owner;
ALTER TABLE zone_list OWNER TO rides_owner;
ALTER TABLE zone_day_total OWNER TO rides_owner;
ALTER VIEW ride_list OWNER TO rides_owner;
GRANT rides_owner TO deployer;

GRANT SELECT ON rides, ride_list, zone_day_total TO ops_api;
GRANT UPDATE (zone, fare) ON rides TO ops_api;
GRANT SELECT ON ride_list TO view_only;
GRANT SELECT (zone, ride_id, ride_day, fare, has_ticket) ON rides TO ana, support;
GRANT SELECT ON staff_zone TO ana;
GRANT SELECT, INSERT ON rides, ride_load TO loader;
GRANT SELECT (zone, ride_id, ride_day) ON rides TO report, report_plain;
GRANT SELECT ON ride_load, zone_list TO report, report_plain;
GRANT SELECT, INSERT, UPDATE, DELETE ON zone_day_total TO report, report_plain;
GRANT SELECT ON rides TO member_of_bypass, bypass_group, restricted_only;
GRANT SELECT, INSERT ON rides TO zone_writer;
