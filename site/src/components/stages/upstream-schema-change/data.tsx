// The SQL, tables and failures of the page. Wording is content/claims/g3.md; outcomes are the DuckDB run's, and the
// partition's bytes are hand-typed.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { Simulated } from "@/components/proto/readouts/simulated";
import { END, FIRST, OPEN_PARKED, partition, repaired, sql, stuck } from "./scenes";

const count = (n: number) => n.toLocaleString("en-US");

// Backlog and deadline: assumed rates, so it is arithmetic and says so.
const EVENTS_A_SECOND = 50;
const STALL_HOURS = 6;
const REPAIRED_A_SECOND = 200;
const RETENTION_HOURS = 24;

const waiting = EVENTS_A_SECOND * STALL_HOURS * 3600;
const net = REPAIRED_A_SECOND - EVENTS_A_SECOND;
const clearSeconds = waiting / net;

export const Blast = () => (
  <Rows
    stack={false}
    caption={`Estimated, assuming ${EVENTS_A_SECOND} events a second, a stall of ${STALL_HOURS} hours, a repaired loader at ${REPAIRED_A_SECOND} a second and ${RETENTION_HOURS} hours of retention`}
    rows={[
      { quantity: `Events waiting after ${STALL_HOURS} hours`, value: count(waiting) },
      { quantity: "Backlog falls by", value: `${net} a second` },
      { quantity: "Time to clear it", value: `${count(clearSeconds)} seconds (${clearSeconds / 3600} hours)` },
      { quantity: "Retention on rides", value: `${RETENTION_HOURS} hours` },
    ]}
  />
);

/** The two records either side of the stuck offset, as the topic holds them. */
// One field a line, so a phone does not cut a name such as fare_cents in two.
const records = partition
  .filter((p) => p.offset === FIRST - 1 || p.offset === FIRST)
  .map((p) => JSON.stringify(JSON.parse(p.raw), null, 1))
  .join("\n");

export const FirstLook = () => (
  <>
    <Simulated />
    <Rows
      stack={false}
      caption="Alert, group tool and loader log, with the values of this incident"
      rows={[
        { what: "Alert", value: "lag of warehouse-loader rising since 08:00" },
        { what: "Group tool", value: `partition 3: committed ${FIRST} unchanged, end ${END} and rising` },
        { what: "Loader log", value: `${stuck.error}, topic rides, partition 3, offset ${FIRST}` },
      ]}
    />
  </>
);

export const Records = () => (
  <CodeCard lang="json" caption={`The records at ${FIRST - 1} and at ${FIRST}`}>
    {records}
  </CodeCard>
);

export const Hypotheses = () => (
  <Rows
    caption="Four causes, ranked, and the check that separates each"
    rows={[
      { cause: "One record the reader cannot read", check: "Offset frozen at one number, same error on restart" },
      { cause: "Sink slow or down", check: "Offset moves slowly, database errors in the log" },
      { cause: "Producer burst", check: "Offset moves as usual, end offset rises faster" },
      { cause: "Reader writes empty fares", check: "No lag at all, share of empty fares jumps" },
    ]}
  />
);

export const RepairChoice = () => (
  <Rows
    caption="Three ways out, and when each is right"
    rows={[
      { way: "Stop, deploy a reader for both shapes, resume", "right when": "the mapping is confirmed and the fix fits inside retention", trap: "everything behind waits" },
      { way: "Park what cannot be read, continue", "right when": "only some records fail, or others cannot wait", trap: "parked records come back late" },
      { way: "Producer rolls back", "right when": "the change was a mistake", trap: "written records remain in the log" },
    ]}
  />
);

/** Offsets that ended in each outcome, in order of first appearance; a run of neighbours reads "a to b". */
const byOutcome = repaired.outcomes.reduce<Map<string, number[]>>((map, { offset, outcome }) => map.set(outcome, [...(map.get(outcome) ?? []), offset]), new Map());
const span = (list: number[]) => (list.length > 1 ? `${list[0]} to ${list[list.length - 1]}` : String(list[0]));

export const Outcomes = () => (
  <Rows
    stack={false}
    caption="Outcome of each offset after the repair"
    rows={[...byOutcome].map(([outcome, list]) => ({ outcome, offsets: span(list) }))}
  />
);

export const Proof = () => (
  <Rows
    stack={false}
    caption="Checks by offset after the repair"
    rows={[
      { check: `Seen offsets from ${FIRST}`, value: repaired.proof.seen_from_stuck },
      { check: `End offset ${END} minus ${FIRST}`, value: repaired.proof.end_minus_start },
      { check: "Parked records still open", value: OPEN_PARKED },
    ]}
  />
);

export const Rides = () => (
  <Rows
    stack={false}
    caption="Each ride after the repair, by version and fare in cents"
    rows={repaired.rides.map((r) => ({ ride_id: r.ride_id, version: r.version, fare_cents: r.fare_cents }))}
  />
);

export const Alerts = () => (
  <Rows
    caption="Three alerts, and what each one catches"
    rows={[
      { alert: "Lag age against retention", catches: "a stalled loader long before the deadline" },
      { alert: "Parked count and oldest age", catches: "a pile that nobody reads" },
      { alert: "Share of empty fares", catches: "a reader that writes empty fares without an error" },
    ]}
  />
);

const CAPTION = { seen_insert: "The seen insert: no row back means a repeat", upsert: "The write of a ride, for a higher version only", repair_fill: "Repair mode only: fill an empty fare" } as const;
/** One of the SQL files the run executed, as written; CodeCard drops its comments. */
export const Sql = ({ of }: { of: keyof typeof CAPTION }) => (
  <CodeCard lang="sql" caption={CAPTION[of]}>
    {sql[of]}
  </CodeCard>
);

const BROKEN = [
  ["The offset was moved past the bad record by hand", "the seen count is short of end minus start", "stop the consumers, reset the group back to the first missing offset and replay it; the version guard refuses repeats"],
  ["Records were removed by retention first", "the stuck offset is below the earliest offset of the partition", "keep the consumers stopped and set the group to the partition's earliest offset by hand, because the default would start at the end and pass the records still kept; reload the removed range from the producer's database, and say which range"],
  ["Offsets expired after a long stop", "the loader starts at the end and the seen offsets have a gap", "stop the consumers and reset each partition to its first missing offset, the last seen offset before the gap plus one; the seen rows refuse the repeats"],
  ["The reader writes empty fares", "the empty share jumps with no error", "fix the reader, then run repair mode over the named range: it fills a fare stored empty when the versions are equal"],
  ["A parked pile nobody reads", "the open count and its age grow", "alert on age and give each reason an owner"],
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
