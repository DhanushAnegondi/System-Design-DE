// The step table, the choice table, the sizing, the failures and the follow-ups. Wording is content/claims/f5.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { at, clock, credits, mbPerFile, megabytes, nightlyCredits, statementsFor } from "./rules";

export const Steps = () => (
  <Rows
    caption="Who runs each step and what a reader sees"
    rows={[
      { Step: "Land", "Who runs it": "The export job, ours", Writes: "The 24 files, then the manifest", "A reader sees": "The previous batch" },
      { Step: "Load", "Who runs it": "The load task, on the load warehouse", Writes: "The raw tables and one row in batch_log", "A reader sees": "The previous batch" },
      { Step: "Build and test", "Who runs it": "dbt, on the build warehouse", Writes: "The build schema only", "A reader sees": "The previous batch" },
      { Step: "Publish", "Who runs it": "The publish task", Writes: "One schema swap, the only write to the live schema", "A reader sees": "The new batch, all at once" },
      { Step: "Read", "Who runs it": "The dashboard and the finance job, on their own warehouse", Writes: "Nothing", "A reader sees": "One batch, named by batch_info" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Three choices and when the other one is right"
    rows={[
      { Decision: "Load", "We choose": "COPY per batch: one closed set of files and one result a night", "The other is right when": "Snowpipe: files arrive all day and readers need rows within minutes, and the transform then needs its own cadence" },
      { Decision: "Build and publish", "We choose": "A clone, tests, then one swap: a whole tested schema at once", "The other is right when": "Dynamic tables: each table can be refreshed on its own freshness target and no test gate over all the models is needed" },
      { Decision: "Run", "We choose": "Snowflake tasks, for a load and a dbt build inside the warehouse", "The other is right when": "Airflow: the run spans tools outside the warehouse or many teams" },
    ]}
  />
);

const count = (n: number) => n.toLocaleString("en-US");
const RIDES = 200_000;
const BYTES = 400;
const FILES = 24;
const SCALE = 100;
// A build 3 times as long: the load ends 01:02, the build runs 60 minutes, the publish takes 2 more.
const LONG_BUILD = 3 * 20;
const publishAt = (build: number) => at(1, 2) + build + 2;
// A month is 30 nights; the sum of fractions is rounded to a tenth before it is shown.
const month = (night: number) => Number((night * 30).toFixed(1));

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> {count(RIDES)} rides a day at {BYTES} bytes each in the compressed files, {FILES} hourly files, the manifest at 01:00, a load of 2 minutes on an X-Small warehouse (1 credit an hour), a dbt build of 20 minutes on a Medium warehouse (4 credits an hour) with 20 models, and auto-suspend at 60 seconds on both.
    </p>
    <Rows
      caption="Files, credits and freshness"
      rows={[
        { Quantity: "Files a day", Result: `${count(RIDES)} rides x ${BYTES} bytes = ${megabytes(RIDES, BYTES)} MB a day, ${megabytes(RIDES, BYTES)} / ${FILES} = ${mbPerFile(RIDES, BYTES, FILES).toFixed(1)} MB a file, far under the 100 to 250 MB guide` },
        { Quantity: "At 100 times", Result: `${count(RIDES * SCALE)} rides x ${BYTES} bytes = ${count(megabytes(RIDES * SCALE, BYTES))} MB a day, ${count(megabytes(RIDES * SCALE, BYTES))} / ${FILES} = ${mbPerFile(RIDES * SCALE, BYTES, FILES).toFixed(0)} MB a file, at the guide's size or larger` },
        { Quantity: "FILES list", Result: `${FILES} names, so ${statementsFor(FILES) === 1 ? "one statement" : `${statementsFor(FILES)} statements`}. One file a minute is ${count(1_440)} names, so ${statementsFor(1_440)} statements` },
        {
          Quantity: "Credits a night",
          Result: `Work: 1 x 2/60 + 4 x 20/60 = ${credits(1, 2).toFixed(3)} + ${credits(4, 20).toFixed(3)} = ${(credits(1, 2) + credits(4, 20)).toFixed(3)}. With 60 seconds of auto-suspend: 1 x 3/60 + 4 x 21/60 = ${credits(1, 2, 60).toFixed(2)} + ${credits(4, 20, 60).toFixed(2)} = ${nightlyCredits(60).toFixed(2)}, so ${month(nightlyCredits(60))} a month. At the default 600 seconds: 1 x 12/60 + 4 x 30/60 = ${credits(1, 2, 600).toFixed(1)} + ${credits(4, 20, 600).toFixed(1)} = ${nightlyCredits(600).toFixed(1)}, so ${month(nightlyCredits(600))} a month`,
        },
        { Quantity: "Freshness", Result: `Manifest 01:00, publish ${clock(publishAt(20))}: a ride finished at 23:59 is visible after 85 minutes. A build 3 times as long publishes at ${clock(publishAt(LONG_BUILD))} and skips the next start of an hourly schedule` },
      ]}
    />
  </>
);

const BROKEN = [
  [
    "A file named in the manifest is missing",
    "The load task fails, batch_log shows failed, and readers still show the previous batch.",
    "The exporter writes the file and the same load reruns: the rerun loads every file not loaded yet.",
  ],
  [
    "A batch older than 64 days is loaded again",
    "COPY cannot tell and skips the files, or under FORCE it duplicates rows, and the check on file and row finds more than one.",
    "Never FORCE, and our check refuses the rerun. If the day must be loaded again, the exporter writes it as a new batch with new file names and its own manifest, the load task loads it and sets the old batch to replaced, and outside the 3-day window that model is rebuilt.",
  ],
  [
    "An empty day",
    "Every generic test passes and the volume test fails, so batch_info keeps the previous batch.",
    "The exporter writes the day again as a new batch with its own manifest, and the empty one is never published.",
  ],
  [
    "A test fails after upstream models are built",
    "The age of batch_info grows and the run shows failed.",
    "Fix the cause and rerun that night's run before the next one starts. The load task finds every file loaded, counts the batch's rows against the manifest again and sets the batch back to loaded, which it never does for a batch the publish task failed in a rollback. The build then starts from a new clone, so nothing half-built remains. If a newer batch has been published in the meantime, the day comes back as a new batch instead.",
  ],
  [
    "The swap published a wrong batch",
    "A reader's number differs from the source count.",
    "The publish task sets the batch to failed and swaps back if the live schema still shows the batch, while the previous schema is still the build schema. Otherwise rebuild from raw.",
  ],
  [
    "A column added to fct_rides never appears in the table",
    "The column is in the model's code and not in the table.",
    "Set on_schema_change on the model or rebuild that model. Old rows stay empty for the new column until it is rebuilt.",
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
    "A revenue test fails at 01:19. What do readers see?",
    "The previous batch with a banner: the build was in a clone and never swapped. Built in place they would already see the new fct_rides and the new daily_revenue that failed, because dbt builds a model before it runs that model's tests.",
    "The pipeline fails.",
  ],
  [
    "How do you rerun a batch?",
    "With the same manifest: load metadata prevents reloading within 64 days, past that our check refuses and a new batch is used, and the build merges by key.",
    "Run it again with FORCE.",
  ],
  [
    "Why not just use dynamic tables?",
    "Each refresh is atomic for its table and aims at a freshness target, but nothing swaps a whole tested schema at once. They fit when per-table freshness is the need.",
    "They are newer.",
  ],
  [
    "An empty day passed every test. Why?",
    "A data test with zero failing rows passes, so add a volume check against the manifest.",
    "Add more not_null tests.",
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
