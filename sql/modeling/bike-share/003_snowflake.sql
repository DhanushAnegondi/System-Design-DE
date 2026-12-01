-- The normalized view: two dimensions give up their repeating attributes to outriggers.
DROP SCHEMA IF EXISTS bikeshare_snow CASCADE;
CREATE SCHEMA bikeshare_snow;

CREATE TABLE bikeshare_snow.dim_zone (
    zone_key integer PRIMARY KEY,
    zone_name text NOT NULL UNIQUE,
    depot_name text NOT NULL
);
INSERT INTO bikeshare_snow.dim_zone
SELECT
    row_number() OVER (ORDER BY zone_name),
    zone_name,
    depot_name
FROM bikeshare.dim_station
GROUP BY zone_name, depot_name;

CREATE TABLE bikeshare_snow.dim_station (LIKE bikeshare.dim_station INCLUDING ALL);
ALTER TABLE bikeshare_snow.dim_station
DROP COLUMN zone_name,
DROP COLUMN depot_name,
ADD COLUMN zone_key integer NOT NULL REFERENCES bikeshare_snow.dim_zone;
INSERT INTO bikeshare_snow.dim_station
SELECT
    s.station_key,
    s.station_id,
    s.station_name,
    s.capacity,
    s.valid_from,
    s.valid_to,
    s.is_current,
    z.zone_key
FROM bikeshare.dim_station AS s
INNER JOIN bikeshare_snow.dim_zone AS z ON s.zone_name = z.zone_name;

CREATE TABLE bikeshare_snow.dim_part_category (
    category_key integer PRIMARY KEY,
    category_name text NOT NULL UNIQUE,
    check_every_days integer NOT NULL
);
INSERT INTO bikeshare_snow.dim_part_category
SELECT
    row_number() OVER (ORDER BY category_name),
    category_name,
    check_every_days
FROM bikeshare.dim_part
GROUP BY category_name, check_every_days;

CREATE TABLE bikeshare_snow.dim_part (LIKE bikeshare.dim_part INCLUDING ALL);
ALTER TABLE bikeshare_snow.dim_part
DROP COLUMN category_name,
DROP COLUMN check_every_days,
ADD COLUMN category_key integer NOT NULL REFERENCES bikeshare_snow.dim_part_category;
INSERT INTO bikeshare_snow.dim_part
SELECT
    p.part_key,
    p.part_code,
    p.part_name,
    p.unit_cost_eur,
    c.category_key
FROM bikeshare.dim_part AS p
INNER JOIN bikeshare_snow.dim_part_category AS c ON p.category_name = c.category_name;

COMMENT ON TABLE bikeshare_snow.dim_zone IS 'One row per city zone.';
COMMENT ON TABLE bikeshare_snow.dim_station IS 'One row per version of a station.';
COMMENT ON TABLE bikeshare_snow.dim_part_category IS 'One row per part category.';
COMMENT ON TABLE bikeshare_snow.dim_part IS 'One row per spare part.';
COMMENT ON COLUMN bikeshare_snow.dim_zone.zone_name IS 'NK';
COMMENT ON COLUMN bikeshare_snow.dim_zone.depot_name IS 'SCD 1';
COMMENT ON COLUMN bikeshare_snow.dim_part_category.category_name IS 'NK';
COMMENT ON COLUMN bikeshare_snow.dim_part_category.check_every_days IS 'SCD 1';
