-- step: rollout
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
CREATE POLICY zone_request ON rides TO ops_api, view_only
    USING (zone = nullif(current_setting('app.zone', true), ''));
CREATE POLICY analyst ON rides FOR SELECT TO ana
    USING (zone IN (SELECT s.zone FROM staff_zone AS s WHERE s.staff = current_user));
CREATE POLICY loader_all ON rides FOR ALL TO loader USING (true) WITH CHECK (true);
ALTER TABLE rides ENABLE ROW LEVEL SECURITY;
COMMIT;

-- step: request
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT set_config('app.zone', 'z1', true);
SELECT ride_id, fare FROM rides ORDER BY ride_id;
COMMIT;

-- step: count_per_zone
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT set_config('app.zone', 'z1', true);
SELECT zone, count(*) FROM rides GROUP BY zone ORDER BY zone;
COMMIT;

-- step: column_grant
BEGIN ISOLATION LEVEL READ COMMITTED;
REVOKE SELECT ON TABLE rides FROM ops_api;
GRANT SELECT (zone, ride_id, ride_day, fare, has_ticket) ON TABLE rides TO ops_api;
COMMIT;

-- step: email_refused
SELECT rider_email FROM rides;

-- step: view_invoker
BEGIN ISOLATION LEVEL READ COMMITTED;
GRANT SELECT (zone, ride_id, fare) ON TABLE rides TO view_only;
ALTER VIEW ride_list SET (security_invoker = true);
COMMIT;

-- step: support_policy
CREATE POLICY ticket ON rides FOR SELECT USING (has_ticket);

-- step: support_repair
BEGIN ISOLATION LEVEL READ COMMITTED;
DROP POLICY ticket ON rides;
CREATE POLICY ticket ON rides FOR SELECT TO support USING (has_ticket);
COMMIT;

-- step: load
INSERT INTO rides (zone, ride_id, ride_day, rider_email, fare, has_ticket)
VALUES
    ('z1', 'r6', DATE '2026-03-01', 'f@example.com', 12, false),
    ('z2', 'r7', DATE '2026-03-01', 'g@example.com', 9, false)
ON CONFLICT (zone, ride_id) DO NOTHING;

-- step: report_guard
SET row_security = off;
SELECT count(*) FROM rides;

-- step: totals_policy
BEGIN ISOLATION LEVEL READ COMMITTED;
CREATE POLICY zone_request ON zone_day_total FOR SELECT TO ops_api
    USING (zone = nullif(current_setting('app.zone', true), ''));
ALTER TABLE zone_day_total ENABLE ROW LEVEL SECURITY;
COMMIT;

-- step: publish
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL row_security = off;
SELECT pg_advisory_xact_lock(230023);
CREATE TEMP TABLE publish_set ON COMMIT DROP AS
    SELECT l.zone, l.ride_day, count(r.ride_id)::int AS rides
    FROM ride_load AS l
    LEFT JOIN rides AS r ON r.zone = l.zone AND r.ride_day = l.ride_day
    WHERE l.ride_day = DATE '2026-03-01'
    GROUP BY l.zone, l.ride_day;
DELETE FROM zone_day_total AS t
USING publish_set AS s
WHERE t.zone = s.zone AND t.ride_day = s.ride_day;
INSERT INTO zone_day_total (zone, ride_day, rides, complete)
    SELECT zone, ride_day, rides, true FROM publish_set;
UPDATE zone_day_total AS t SET complete = false
WHERE t.ride_day = DATE '2026-03-01'
    AND NOT EXISTS (SELECT FROM publish_set AS s WHERE s.zone = t.zone);
SELECT z.zone AS missing_zone
FROM zone_list AS z
WHERE NOT EXISTS (SELECT FROM publish_set AS s WHERE s.zone = z.zone)
ORDER BY z.zone;
COMMIT;

-- step: rls_on
SELECT relname, relrowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')
ORDER BY relname;

-- step: policies
SELECT tablename, policyname, permissive, roles::text, cmd, qual
FROM pg_policies
ORDER BY tablename, policyname;

-- step: bypassers
SELECT rolname, rolsuper, rolbypassrls
FROM pg_roles
WHERE rolsuper OR rolbypassrls
ORDER BY rolname;

-- step: owner_members
SELECT c.relname, r.rolname
FROM pg_class AS c
JOIN pg_roles AS r ON pg_has_role(r.oid, c.relowner, 'MEMBER') AND NOT r.rolsuper
WHERE c.relnamespace = 'public'::regnamespace AND c.relrowsecurity
ORDER BY c.relname, r.rolname;

-- step: end_sessions
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'ana';

-- step: sessions_left
SELECT count(*) AS sessions_left FROM pg_stat_activity WHERE usename = 'ana';
