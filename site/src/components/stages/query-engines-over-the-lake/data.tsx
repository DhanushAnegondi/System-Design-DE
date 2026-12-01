// The engine table, the sizing, the failures, the follow-ups and the settings. Wording is content/claims/e3.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { clustersFor, inFlight } from "./rules";

export const Engines = () => (
  <Rows
    caption="Which engine, and when it is the right one (our judgement)"
    rows={[
      { Kind: "Serverless service", Example: "Athena", "Right when": "queries are irregular and you want nothing to keep running", "You manage": "workgroups and quotas" },
      { Kind: "Sized warehouses", Example: "Snowflake, Databricks SQL", "Right when": "dashboards are steady and users are many", "You manage": "size, maximum clusters, timeouts" },
      { Kind: "Own cluster", Example: "Spark", "Right when": "the work is heavy transforms and writes", "You manage": "applications and scheduler" },
      { Kind: "In process", Example: "DuckDB", "Right when": "one person or one job works on one machine", "You manage": "one process" },
    ]}
  />
);

const RATE = 120;
const row = (seconds: number) => {
  const concurrent = inFlight(RATE, seconds);
  return { "Each query runs": `${seconds} seconds`, "In flight on average": `${RATE / 60} x ${seconds} = ${concurrent}`, "Clusters, at least": `${concurrent} / 10 = ${clustersFor(concurrent)}` };
};

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> a steady 120 dashboard queries a minute, which is {RATE / 60} a second. Peaks are higher than the average.
    </p>
    <Rows caption="The same arrivals, when each query slows down" rows={[row(10), row(30)]} />
    <p className="mt-4">
      The cluster column applies to Databricks classic and pro warehouses, where one cluster for every 10 concurrent queries is recommended. Set the maximum number of clusters for the peak and watch Peak Queued Queries: a value that stays above 0 may call for a larger size or more clusters. The advice to set the maximum for the peak is given for serverless warehouses, so using it for classic and pro is our choice. A warehouse queue holds at most 1,000 queries.
    </p>
    <p className="mt-4">
      Compare the average with your Athena query quota. A reservation of 256 DPUs (data processing units) can support about twice the concurrent queries of one with 128 DPUs, and a reservation needs at least 4 DPUs.
    </p>
  </>
);

const BROKEN = [
  ["A long scan takes the shared compute", "short queries are queued or slow while it runs.", "give it its own warehouse, reservation, or application with a resource limit."],
  ["A Snowflake queue grows without end", "queued time rises, and with STATEMENT_QUEUED_TIMEOUT_IN_SECONDS at 0 nothing is cancelled.", "set a queue timeout, add capacity, and show the last answer with the time it was read."],
  ["Athena refuses queries at the quota", "the client gets TooManyRequestsException.", "cap and retry with backoff, then add a reservation or raise the quota."],
  ["Two engines give two totals", "the numbers differ by recent rides.", "compare them on one snapshot ID."],
  ["An engine reads an older refresh", "the Snowflake total trails the Spark total after a commit.", "wait for a refresh or run one, then compare again while the writer is idle."],
  ["The long scan hits the Athena time limit", "the scientist's query is cancelled before it finishes, at the DML (data manipulation language) query timeout.", "split it by date range, or run it in Spark."],
] as const;

export const Breaks = () => (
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
  ["The dashboard is slow only on Mondays. First step?", "Split queued time from run time.", "A bigger warehouse."],
  ["Does a bigger warehouse fix concurrency?", "A bigger size can clear a queue too, and it helps slow queries. For many users, more clusters (Enterprise Edition) or separate warehouses fit better.", "Yes."],
  ["We made two workgroups. Are they isolated?", "The quotas are still shared. Reserve capacity for the important one.", "Yes."],
  ["Why not use one engine for everything?", "Fewer parts and one set of behaviours. Add a second only for a workload the first serves badly.", "Use the fastest engine."],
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

export const EngineSettings = () => (
  <Reveal label="Show the settings for each engine">
    <p className="mt-3 text-name">Athena</p>
    <ul className="list-disc pl-6">
      <li>Data usage controls sit on workgroups: a per-query one cancels a query past its threshold, and a workgroup-wide one raises an alarm.</li>
      <li>A DML query that runs past its DML query timeout is cancelled. An increase can be requested, up to 240 minutes.</li>
    </ul>
    <p className="mt-3 text-name">Snowflake</p>
    <ul className="list-disc pl-6">
      <li>MAX_CONCURRENCY_LEVEL in general limits the statements a warehouse cluster runs at once, with exceptions for smaller and larger statements. Its default is 8.</li>
      <li>STATEMENT_QUEUED_TIMEOUT_IN_SECONDS is how long a statement may stay queued. At 0, the default, there is no queue timeout.</li>
      <li>Multi-cluster warehouses add compute for concurrency. They need Enterprise Edition or higher.</li>
    </ul>
    <p className="mt-3 text-name">Spark</p>
    <ul className="list-disc pl-6">
      <li>Inside one application, jobs run first in, first out by default, so large early jobs can delay later ones significantly.</li>
      <li>Setting spark.scheduler.mode to FAIR shares one application&apos;s resources between its jobs roughly equally.</li>
    </ul>
  </Reveal>
);
