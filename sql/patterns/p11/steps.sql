-- {version} is a whole number filled in by sdde.viewswap; %(name)s are bound parameters.

-- step: build
-- The primary key refuses a second price for a zone.
CREATE TABLE p11.rates_v{version} (zone text PRIMARY KEY, cents_per_minute int NOT NULL);

-- step: add_rate
INSERT INTO p11.rates_v{version} VALUES (%(zone)s, %(cents)s);

-- step: missing_zones
SELECT z.zone FROM (VALUES ('north'), ('south'), ('east')) AS z (zone)
WHERE NOT EXISTS (SELECT 1 FROM p11.rates_v{version} AS r WHERE r.zone = z.zone)
ORDER BY z.zone;

-- step: bad_prices
SELECT zone FROM p11.rates_v{version} WHERE NOT (cents_per_minute > 0) ORDER BY zone;

-- step: rows
SELECT zone, cents_per_minute FROM p11.rates_v{version} ORDER BY zone;

-- step: view
SELECT zone, cents_per_minute FROM p11.current_rates ORDER BY zone;

-- step: release
SELECT live_version, highest_version FROM p11.release WHERE name = 'current_rates';

-- step: publish
UPDATE p11.release
SET live_version = %(new)s, highest_version = %(new)s
WHERE name = 'current_rates'
  AND live_version = %(expected)s
  AND %(new)s > highest_version;

-- step: roll_back
UPDATE p11.release
SET live_version = %(new)s
WHERE name = 'current_rates'
  AND live_version = %(expected)s
  AND %(new)s < %(expected)s;

-- step: replace_view
CREATE OR REPLACE VIEW p11.current_rates AS
SELECT zone, cents_per_minute FROM p11.rates_v{version};

-- step: lock_timeout
SELECT set_config('lock_timeout', %(timeout)s, true);

-- step: waiting
SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = %(pid)s;

-- step: view_lock
SELECT mode, granted FROM pg_locks
WHERE pid = %(pid)s AND relation = 'p11.current_rates'::regclass AND NOT granted;

-- step: spare_view
CREATE VIEW p11.spare AS SELECT zone, cents_per_minute FROM p11.rates_v2;

-- step: spare_renamed
CREATE OR REPLACE VIEW p11.spare AS SELECT zone, cents_per_minute AS price FROM p11.rates_v2;

-- step: spare_appended
CREATE OR REPLACE VIEW p11.spare AS
SELECT zone, cents_per_minute, 'peak'::text AS note FROM p11.rates_v2;

-- step: spare_columns
SELECT * FROM p11.spare LIMIT 0;

-- step: drop_spare
DROP VIEW p11.spare;

-- step: as_reader
SET ROLE p11_reader;

-- step: drop_version
DROP TABLE p11.rates_v{version};
