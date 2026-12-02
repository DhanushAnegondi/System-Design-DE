// The SQL, tables and failures of the page. Wording is content/claims/g2.md; counts are the DuckDB run's.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { after, BAD_KEYS, before, CENTS, proof, sql } from "./scenes";

const count = (n: number) => n.toLocaleString("en-US");

// Blast radius at the real volume: assumed, so it is arithmetic and says so.
const S7_RIDES_A_DAY = 400;
const DAYS = 3;
const FARE_CENTS = 350;
const RIDES_A_DAY = 100_000;
const DAYS_KEPT = 365;
const RUN_KEYS = 5_000;

const ridesDoubled = S7_RIDES_A_DAY * DAYS;
const extraCents = ridesDoubled * FARE_CENTS;

export const Blast = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming 400 rides a day at s7, a fare of 350 cents and 3 days"
    rows={[
      { quantity: "Rides with two rows", value: count(ridesDoubled) },
      { quantity: "Extra gold rows", value: count(ridesDoubled) },
      { quantity: "Revenue too high, in cents", value: count(extraCents) },
      { quantity: "The same, in whole units", value: `${count(extraCents / 100)}.00` },
    ]}
  />
);

export const Tables = () => (
  <Rows
    caption="The three tables, one row per key"
    rows={[
      { table: "silver_rides", "one row is": "a ride, in its latest version", "keyed by": "ride_id" },
      { table: "stations", "one row is": "a station: its name and when it was updated", "keyed by": "station_id" },
      { table: "gold_rides", "one row is": "a ride with its station name", "keyed by": "ride_id" },
    ]}
  />
);

const copies = before.first_look.filter((r) => r.step === "gold_rides");
const station = before.first_look.filter((r) => r.step === "stations");

export const FirstLook = () => (
  <Rows
    stack={false}
    caption={`Copies per key: ${BAD_KEYS + station.length} lines, five shown`}
    rows={[
      ...station.map((r) => ({ step: r.step, dup_key: r.dup_key, copies: r.copies })),
      ...copies.slice(0, 3).map((r) => ({ step: r.step, dup_key: r.dup_key, copies: r.copies })),
      { step: "gold_rides", dup_key: `${copies.length - 3} more rides`, copies: 2 },
    ]}
  />
);

export const GoldCopies = () => (
  <Rows
    stack={false}
    caption="The two gold rows of ride r103"
    rows={before.r103.gold_rides.map((r) => ({ ride_id: r.ride_id, station_name: r.station_name, fare_cents: r.fare_cents }))}
  />
);

export const Hypotheses = () => (
  <Rows
    caption="Four causes, ranked, and the check that separates each"
    rows={[
      { cause: "Join fan-out", check: "stations has a key with 2 rows, and the gold copies differ in station_name", "our case": "yes: s7 twice, names differ" },
      { cause: "Silver already doubled", check: "silver has more than 1 row for a ride", "our case": "no: silver returns no line" },
      { cause: "Second writer into gold", check: "silver and stations are clean, the gold copies are identical, and query history shows two writers", "our case": "no: stations is not clean, and the copies differ" },
      { cause: "Same raw file loaded twice", check: "raw has copies and silver does not, so it is not this boundary", "our case": "no: silver is clean" },
    ]}
  />
);

export const RepairChoice = () => (
  <Rows
    caption="Three ways to repair, and when each is right"
    rows={[
      { way: "Rebuild the bad keys from silver (ours)", "right when": "silver is clean and the bad keys are a small part", trap: "every bad key must be present in silver" },
      { way: "Delete the extra copies in place", "right when": "the copies are identical and no upstream rebuild exists", trap: "choosing among differing copies is a guess, and here the names differ" },
      { way: "Rebuild the whole table", "right when": "the cause touched keys you cannot list", trap: "it is long, and the table object must stay: insert and delete, never recreate" },
    ]}
  />
);

export const Proof = () => (
  <Rows
    stack={false}
    caption="Checks by key, before and after the repair"
    rows={[
      { check: "Rides with two rows", before: BAD_KEYS, after: after.first_look.length },
      { check: "Gold rows", before: before.rows.gold_rides, after: after.rows.gold_rides },
      { check: "Distinct ride ids", before: before.rows.gold_rides - BAD_KEYS, after: after.rows.gold_rides },
      { check: "Rows unlike silver", before: "-", after: proof.rows_differing_from_silver },
    ]}
  />
);

export const PerDay = () => (
  <Rows
    stack={false}
    caption={`Cents per day: silver, gold before and gold after the repair (${count(CENTS.wrong)} against ${count(CENTS.right)} over the three days)`}
    rows={before.cents_per_day.map((day, i) => ({
      day: new Date(`${day.ride_date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      silver: count(day.silver),
      gold: count(day.gold),
      repaired: count(after.cents_per_day[i].gold),
    }))}
  />
);

export const Checks = () => (
  <Rows
    caption="Estimated, assuming 100,000 rides a day and 365 days kept"
    rows={[
      { check: "Every key in gold", reads: `${count(RIDES_A_DAY * DAYS_KEPT)} rows grouped`, runs: "weekly" },
      { check: "Only the keys the run wrote", reads: `${count(RUN_KEYS)} keys, assumed`, runs: "after every run" },
    ]}
  />
);

const CAPTION = { first_look: "Copies per key, in every table", tie_check: "A tie on station and time", repair: "The repair, run step by step" } as const;
/** One of the SQL files the run executed, as written; CodeCard drops its comments. */
export const Sql = ({ of }: { of: keyof typeof CAPTION }) => (
  <CodeCard lang="sql" caption={CAPTION[of]}>
    {sql[of]}
  </CodeCard>
);

const BROKEN = [
  ["The cause is left in place","the duplicates return on the next run", "fix the join and the stations load, then run the repair again"],
  ["A task is still running during the repair", "the row counts differ and rows come back", "roll back, then wait until no run is executing"],
  ["A bad key is absent from silver", "the three counts differ", "stop; put that ride back into silver first"],
  ["The stream goes stale during a long repair", "the stream shows stale", "recreate it and reload that range from the source table, then compare per key"],
  ["Totals built from gold stay wrong", "gold passes the per-key check and the revenue table is still high", "rebuild the affected days and resend the exports with a new revision"],
] as const;

export const Faults = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}.</p>
        <p>Repair: {repair}.</p>
      </Reveal>
    ))}
  </>
);
