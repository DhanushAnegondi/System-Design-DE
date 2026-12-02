// The lesson's tables and code cards (content/claims/p22.md). Counts come from the PostgreSQL capture; the
// estimate is arithmetic from the assumption stated beside it. The code is kept here because MDX strips the
// indentation of a template literal.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p22.json";

const n = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

// Every card runs in psql as printed, over these tables (tests/pg/test_p22_cards.py).
export const SchemaSql = () => (
  <CodeCard lang="sql" caption="Tables the SQL here uses">{`CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE riders (
  email text PRIMARY KEY
);
CREATE TABLE token_map (
  email text PRIMARY KEY,
  token uuid NOT NULL
    DEFAULT gen_random_uuid()
);
CREATE TABLE trips (
  trip_id text PRIMARY KEY,
  token bytea NOT NULL,
  key_version int NOT NULL,
  zone text NOT NULL,
  birth_year int NOT NULL,
  ride_day date NOT NULL
);
CREATE TABLE block_list (
  token bytea PRIMARY KEY,
  key_version int NOT NULL
);
CREATE VIEW ride_bands AS
SELECT token, key_version,
  ride_day, zone,
  CASE
    WHEN 2026 - birth_year < 20
      THEN 'under 20'
    WHEN 2026 - birth_year < 30
      THEN '20-29'
    WHEN 2026 - birth_year < 50
      THEN '30-49'
    ELSE '50+'
  END AS age_band
FROM trips;
CREATE TABLE release_periods (
  period text PRIMARY KEY
);
CREATE TABLE release_cells (
  period text NOT NULL
    REFERENCES release_periods,
  zone text NOT NULL,
  age_band text NOT NULL,
  riders int NOT NULL,
  PRIMARY KEY (period, zone, age_band)
);`}</CodeCard>
);

export const TokenQuery = () => (
  <CodeCard lang="sql" caption="Keyed token: key1 is the secret key">{`SELECT hmac(
  convert_to(lower(btrim(email)), 'UTF8'),
  convert_to(:'key1', 'UTF8'),
  'sha256') AS token
FROM riders;`}</CodeCard>
);

export const MappingQuery = () => (
  <CodeCard lang="sql" caption="Random token: add it if new, then read it">{`INSERT INTO token_map (email)
VALUES (lower(btrim(:'email')))
ON CONFLICT (email) DO NOTHING;

SELECT token
FROM token_map
WHERE email = lower(btrim(:'email'));`}</CodeCard>
);

export function ZoneCells() {
  const merged = capture.release.released;
  const rows = capture.release.ten_year_cells.map(([, age, riders]) => {
    const [, band, count] = merged[String(age) === merged[0][1] ? 0 : 1];
    return { Age: String(age), Riders: String(riders), "Released as": `${band}: ${count}` };
  });
  const { printed_total: total, published, recovered } = capture.suppressed;
  return (
    <>
      <Rows caption="Zone z1 by age" rows={rows} />
      <p>
        Hiding only the 40-49 group while still printing the total, {total}, gives it away: {total} - {published.map((c) => c[2]).join(" - ")} = {recovered}.
      </p>
    </>
  );
}

export function ManyTrips() {
  const { riders, trips } = capture.many_trips;
  return (
    <p>
      Count riders, not rows. Take a group of {riders} riders with {trips} trips: <code>count(*)</code> says {trips} and lets it through, <code>count(DISTINCT token)</code> says {riders} and stops it.
    </p>
  );
}

export function CellSizes() {
  const riders = 100_000;
  const row = (design: string, columns: string, groups: number) => ({ Design: design, "Released columns": columns, Groups: n(groups), "Riders per group": n(riders / groups) });
  return (
    <>
      <p>Estimated, assuming {n(riders)} riders spread evenly over every combination.</p>
      <Rows
        caption="Estimated riders per group"
        rows={[
          row("exact", "200 zones, 60 birth years, 3 genders", 200 * 60 * 3),
          row("banded", "200 zones, 6 age bands, 3 genders", 200 * 6 * 3),
          row("coarse", "20 districts, 6 age bands, 3 genders", 20 * 6 * 3),
        ]}
      />
    </>
  );
}

export const BlockedCheck = () => (
  <CodeCard lang="sql" caption="Rows of erased riders: expect 0">{`SELECT count(*)
FROM trips AS t
JOIN block_list AS b
  ON b.token = t.token;`}</CodeCard>
);

export const ErasureAndLoad = () => (
  <>
    <CodeCard lang="sql" caption="Erasure: one transaction">{`BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(:lock);
INSERT INTO block_list
  (token, key_version)
VALUES (:'token', :version)
ON CONFLICT (token) DO NOTHING;
DELETE FROM trips
WHERE token = :'token';
COMMIT;`}</CodeCard>
    <CodeCard lang="sql" caption="Loader: same lock, shared">{`BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT
  pg_advisory_xact_lock_shared(:lock);
INSERT INTO trips
  (trip_id, token, key_version,
   zone, birth_year, ride_day)
SELECT :'trip_id', :'token', :version,
  :'zone', :birth_year, :'ride_day'
WHERE NOT EXISTS (
  SELECT 1 FROM block_list
  WHERE token = :'token')
ON CONFLICT (trip_id) DO NOTHING;
COMMIT;`}</CodeCard>
  </>
);

export const ExpandBlockList = () => (
  <CodeCard lang="sql" caption="Step 2: add the new form of every blocked token">{`BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT pg_advisory_xact_lock(:lock);
INSERT INTO block_list
  (token, key_version)
SELECT hmac(
  token, convert_to(:'key2', 'UTF8'),
  'sha256'), 2
FROM block_list
WHERE key_version = 1
ON CONFLICT (token) DO NOTHING;
COMMIT;`}</CodeCard>
);

export function ConvertRows() {
  const { first_run: first, second_run: second } = capture.convert;
  return (
    <>
      <CodeCard lang="sql" caption="Step 4: convert the rows, safe to run again">{`BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT
  pg_advisory_xact_lock_shared(:lock);
UPDATE trips
SET token = hmac(
      token, convert_to(:'key2', 'UTF8'),
      'sha256'),
    key_version = 2
WHERE key_version = 1;
COMMIT;`}</CodeCard>
      <p>
        Token and version change in the same statement, so a rerun skips converted rows: with {first} rows, the first run changes {first} and the second {second}.
      </p>
    </>
  );
}

export function MixedVersions() {
  const { riders, tokens } = capture.mixed_versions;
  return (
    <p>
      Halfway through, one rider can have rows under both tokens. Then {riders} riders count as {tokens}, and a group that is too small passes the minimum of 5.
    </p>
  );
}

// One statement, so one snapshot: a held, empty or repeated period writes neither its name nor a group.
export const ReleaseQuery = () => (
  <CodeCard lang="sql" caption="Publish: count, check the key version, write">{`WITH released AS (
  SELECT zone, age_band,
    token, key_version
  FROM ride_bands
  WHERE ride_day
    BETWEEN :'first' AND :'last'
),
cells AS (
  SELECT zone, age_band,
    count(DISTINCT token) AS riders
  FROM released
  WHERE (SELECT
    count(DISTINCT key_version)
    FROM released) = 1
  GROUP BY zone, age_band
  HAVING count(DISTINCT token) >= 5
),
named AS (
  INSERT INTO release_periods (period)
  SELECT :'period'
  WHERE EXISTS (SELECT 1 FROM cells)
  ON CONFLICT (period) DO NOTHING
  RETURNING period
)
INSERT INTO release_cells
  (period, zone, age_band, riders)
SELECT period, zone, age_band, riders
FROM named CROSS JOIN cells;`}</CodeCard>
);
