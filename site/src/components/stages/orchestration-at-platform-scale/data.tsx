// The choice table, the estimate, the failures and the follow-ups. Wording is content/claims/e6.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { atOnce, backfillCeiling, waves } from "./rules";

export const Choices = () => (
  <Rows
    caption="Two ways to wait and two ways to share Airflow"
    rows={[
      { Choice: "An asset event", "Right when": "A consumer starts when a producer task succeeds", "What to check or pay": "The ready row says which days, and a sweep covers a lost event" },
      { Choice: "A sensor on another Dag", "Right when": "A short wait on a task you do not control", "What to check or pay": "In poke mode it holds a worker slot" },
      { Choice: "One shared Airflow", "Right when": "The teams trust each other with every Dag and credential", "What to check or pay": "Authors reach all Dags, and multi-team mode is experimental" },
      { Choice: "One Airflow per team", "Right when": "Teams must not reach each other's data", "What to check or pay": "More to run and upgrade (our judgement)" },
    ]}
  />
);

// The numbers of claims 14 and 15: one scheduler, a burst of 120 five-minute tasks at 02:00, a reload of 90 twenty-minute days.
const PARALLELISM = 32;
const BURST = 120;
const BURST_MINUTES = 5;
const RELOAD_DAYS = 90;
const RELOAD_MINUTES = 20;

const burstWaves = (reloadRuns: number) => waves(BURST, PARALLELISM - reloadRuns);
const minutes = (count: number, each: number) => `${count} waves, ${count * each} minutes`;

export const Sizes = () => {
  const goal = waves(BURST, PARALLELISM);
  const ceiling = backfillCeiling(PARALLELISM, BURST, goal);
  return (
    <>
      <p>
        <strong>Estimated, assuming</strong> one scheduler (parallelism {PARALLELISM}), a nightly burst of {BURST} tasks of {BURST_MINUTES} minutes due at 02:00 and spread over Dag runs of at most 16 tasks each, so the 16-per-run limit does not bind, executors with at least {PARALLELISM} free slots, and nothing else running. Scheduling delay is not counted.
      </p>
      <p className="mt-4">
        The burst takes ceil({BURST}/{PARALLELISM}) = {burstWaves(0)} waves, and the last ends about {burstWaves(0) * BURST_MINUTES} minutes later. The same {BURST} tasks in one Dag run take ceil({BURST}/{atOnce(PARALLELISM, 16)}) = {waves(BURST, atOnce(PARALLELISM, 16))} waves, {waves(BURST, atOnce(PARALLELISM, 16)) * BURST_MINUTES} minutes.
      </p>
      <p className="mt-4">
        The reload adds one {RELOAD_MINUTES}-minute task for each of {RELOAD_DAYS} days, with the reprocess behaviour set to completed, and each backfill run holds one slot.
      </p>
      <Rows
        caption="The burst and the reload by backfill runs at once"
        rows={[
          { "Backfill runs at once": "no reload", "Slots for the burst": PARALLELISM, "Burst takes": minutes(burstWaves(0), BURST_MINUTES), "Reload takes": "none" },
          ...[8, 3, ceiling].map((runs) => ({
            "Backfill runs at once": `${runs} at once`,
            "Slots for the burst": PARALLELISM - runs,
            "Burst takes": minutes(burstWaves(runs), BURST_MINUTES),
            "Reload takes": minutes(waves(RELOAD_DAYS, runs), RELOAD_MINUTES),
          })),
        ]}
      />
      <p className="mt-4">
        Lowering the backfill from 8 to 3 does not help: ceil({BURST}/{PARALLELISM - 3}) is still {burstWaves(3)} waves. To keep {goal} waves the burst needs ceil({BURST}/{goal}) = {Math.ceil(BURST / goal)} slots, so the backfill gets at most {ceiling}. Or pause the reload over the window.
      </p>
      <p className="mt-4">
        The first limit is execution slots, not the 128 in default_pool, because a pool does not raise any of the limits above. This is an estimate, not a measured run time.
      </p>
    </>
  );
};

const BROKEN = [
  [
    "Finance ran once for three published days and built one",
    "Input ready versions are newer than the consumer's record.",
    "Have the consumer read every input ready row newer than its record, and build each day where all inputs are ready.",
  ],
  [
    "The reload starves the nightly run",
    "Tasks queue and the nightly deadline passes.",
    "Lower the backfill's max_active_runs until the burst keeps its slots (see Sizing), or pause the reload over the window.",
  ],
  [
    "A producer is paused or never ran",
    "There is no asset event and no failure, so nothing in Airflow complains. Our outside check finds no ready row by the promised time. A task that does not run does not succeed, so we read that no asset event follows.",
    "Page the producer, and consumers keep showing the day as not ready. A reload started with Keep paused leaves its runs queued until the Dag is unpaused.",
  ],
  [
    "Sensors fill the slots they are waiting on",
    "Many sensors are running and producers are queued.",
    "Use reschedule mode or deferral, or wait on an asset instead.",
  ],
  [
    "One team's task reads another's credentials",
    "An audit of the target system shows the wrong job.",
    "Run separate deployments with separate credentials.",
  ],
  [
    "Multi-team mode is on and a consumer never starts",
    "There is no finance run after rides updates, and the sweep builds the days late.",
    "Name the producer team on the asset in the consumer's schedule.",
  ],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  [
    "How does finance know ingestion finished?",
    "A versioned ready record with a daily sweep, and finance's own record of the two input versions it built from. The asset event only says look now.",
    "Run it an hour later.",
  ],
  [
    "Reload 90 days without breaking tonight.",
    "Dry run first, reprocess behaviour set to completed, a cap on the backfill's runs, a pool on the scarce system, and the consumers' rebuilds counted.",
    "Raise parallelism.",
  ],
  [
    "Five teams want one Airflow.",
    "Shared is cheaper to run. State the trust limit and that multi-team mode is experimental, and that a cross-team asset event must be allowed on each asset.",
    "Use pools and they are isolated.",
  ],
  [
    "Five teams share 32 slots and one pool per database. Who decides the pool sizes?",
    "The owner of the scarce system sizes its pool. Teams get a promised ready time and an outside check.",
    "Each team gets its own pool.",
  ],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);

