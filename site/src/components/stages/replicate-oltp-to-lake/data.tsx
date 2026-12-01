// The tables of the page. The wording is content/claims/g10.md; every figure is arithmetic from the assumed inputs in
// rules.ts. Nothing here is run.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import {
  APPLY_PER_SECOND, AVERAGE, BUDGET, COPY_MB_PER_SECOND, PEAK, SCALE_10, SCALE_100, TABLE_GB, WINDOW_HOURS,
  afterFailedRuns, backlog, copySeconds, drainSeconds, HOPS, logGB, margin, minutes, one, worstCase,
} from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const seconds = (n: number) => `${count(n)} s`;
const gb = (n: number, digits = 2) => `${n.toLocaleString("en-US", { maximumFractionDigits: digits })} GB`;
const DAY = 86_400;
const HOUR = 3_600;
const COPY = copySeconds(TABLE_GB, COPY_MB_PER_SECOND);
const [read, write, apply, refresh] = HOPS.map((h) => h.seconds);

export const Size = () => (
  <Rows
    caption="Estimated, assuming a 400 GB table, a peak of 60 changes a second, an average of 7, 1 KB of log a change and a copy at 100 MB a second"
    rows={[
      { quantity: "Changes a day at an average of 7 a second", value: count(AVERAGE * DAY) },
      { quantity: "Log written at the peak", value: `${PEAK} KB a second` },
      { quantity: "Copy of the whole table", value: `${count(COPY)} s, ${Math.round(COPY / 60)} minutes` },
      { quantity: "Log held for 72 hours at the peak", value: gb(logGB(backlog(PEAK, WINDOW_HOURS * HOUR))) },
      { quantity: "Changes applied a second by one large run", value: count(APPLY_PER_SECOND) },
    ]}
  />
);

export const Budget = () => (
  <Rows
    caption="Estimated, assuming these worst cases for each hop: the five minutes as four lines and a margin"
    stack={false}
    rows={[
      { hop: "1. Read log", "worst case": seconds(read), total: seconds(read) },
      { hop: "2. Write log", "worst case": seconds(write), total: seconds(read + write) },
      { hop: "3. Apply", "worst case": seconds(apply), total: seconds(read + write + apply) },
      { hop: "4. Refresh", "worst case": seconds(refresh), total: seconds(worstCase(60, 45)) },
      { hop: "Margin", "worst case": seconds(margin(60, 45)), total: seconds(BUDGET) },
    ]}
  />
);

export const Cadence = () => (
  <Rows
    caption="Estimated, with hops 1, 2 and 4 as above and a run of 45 s: the interval between apply runs"
    rows={[
      { interval: "60 s", "worst case": seconds(worstCase(60, 45)), "one failed run": seconds(afterFailedRuns(60, 45, 1)), verdict: "meets 300 s; two failed runs sit on it" },
      { interval: "2 minutes", "worst case": seconds(worstCase(120, 45)), "one failed run": seconds(afterFailedRuns(120, 45, 1)), verdict: "meets 300 s; one failed run breaches it" },
      { interval: "5 minutes", "worst case": seconds(worstCase(300, 45)), "one failed run": seconds(afterFailedRuns(300, 45, 1)), verdict: "misses: the apply hop alone is 345 s" },
      { interval: "Hourly extract", "worst case": "3,600 s and more", "one failed run": "one more hour", verdict: "misses: the interval alone is 12 budgets" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="How to replicate, and what each choice does not give"
    rows={[
      { choice: "Openflow connector, merge every minute", "right when": "the team wants the destination kept for it, and each table has a key", "does not give": "updates and deletes for a table without a key, or an unsupported change" },
      { choice: "Our loader, stream and task", "right when": "the change rows already land in the warehouse and the code should be SQL", "does not give": "a managed first copy: we write it ourselves" },
      { choice: "Spark or Flink job from Kafka", "right when": "the changes already flow through Kafka, or the lake is written elsewhere", "does not give": "a small system: another job to run and watch" },
      { choice: "Hourly or daily extract", "right when": "an hour or a day is enough", "does not give": "deletes, or any budget under the interval" },
    ]}
  />
);

const outage = (rate: number, hours: number) => backlog(rate, hours * HOUR);
const drain = (waiting: number, arrive: number) => drainSeconds(waiting, APPLY_PER_SECOND, arrive)!;

export const Outages = () => (
  <Rows
    caption="Estimated, assuming 3,000 changes a second applied and arrivals at 60 a second (7 for the pause): what waits after each outage of the capture and how long it takes to drain"
    stack={false}
    rows={[
      { outage: "Down 6 hours", changes: count(outage(PEAK, 6)), drain: `${minutes(drain(outage(PEAK, 6), PEAK))} minutes` },
      { outage: "Down 72 hours", changes: count(outage(PEAK, 72)), drain: `${Math.round(drain(outage(PEAK, 72), PEAK) / 60)} minutes` },
      { outage: "First copy", changes: count(backlog(PEAK, COPY)), drain: `${one(drain(backlog(PEAK, COPY), PEAK))} s` },
      { outage: "Paused 5 days", changes: count(outage(AVERAGE, 120)), drain: `${Math.round(drain(outage(AVERAGE, 120), AVERAGE) / 60)} minutes` },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, with the same assumptions at 10 and 100 times the change rate"
    rows={[
      { quantity: "Peak changes a second", now: count(PEAK), "10 times": count(PEAK * SCALE_10), "100 times": count(PEAK * SCALE_100) },
      { quantity: "Disk for 72 hours of log at the peak", now: gb(logGB(outage(PEAK, 72))), "10 times": gb(logGB(outage(PEAK * SCALE_10, 72)), 1), "100 times": gb(logGB(outage(PEAK * SCALE_100, 72)), 0) },
      { quantity: "Changes waiting after 6 hours at the peak", now: count(outage(PEAK, 6)), "10 times": count(outage(PEAK * SCALE_10, 6)), "100 times": count(outage(PEAK * SCALE_100, 6)) },
      { quantity: "Time to drain them", now: `${minutes(drain(outage(PEAK, 6), PEAK))} minutes`, "10 times": `${Math.round(drain(outage(PEAK * SCALE_10, 6), PEAK * SCALE_10) / 60)} minutes`, "100 times": "never at the peak" },
      { quantity: "Applied a second against the peak", now: "3,000 against 60", "10 times": "3,000 against 600", "100 times": "3,000 against 6,000" },
    ]}
  />
);

const BROKEN = [
  ["The primary fails over", "the source unreachable alert and the promotion itself; a lost update changes no count, so no check sees it", "on PostgreSQL 17 or later with the standby settings in place the slot survives and the capture carries on. On 16 or earlier, resnapshot once the new primary's log point is above the last position the control row applied"],
  ["The capture stops", "the gap between the source's newest change and the lake's grows while the task stays green", "restart it. The slot still holds the log, and the time to catch up is the backlog divided by 2,940 a second"],
  ["A table stops on an unsupported change", "the connector marks the table failed, its gap grows, and the other tables stay fresh", "fix the cause in the source if it is one, such as a missing key, then re-snapshot that table. Its 67 minute copy applies"],
  ["The slot is invalidated", "the connector reports the table failed while the disk is fine", "resnapshot the table, then raise the limit to 72 hours of log"],
  ["The warehouse or storage is down", "the freshness alert; failed runs reach suspension only if they are user errors or timeouts", "resume the task. A stale stream is rebuilt from the change log with no copy from the source"],
  ["TRUNCATE on the source", "the count at one log point differs by the deleted rows", "the connector: re-snapshot the table. Our variant: reload with the reload rule. Then remove the privilege"],
  ["A snapshot was skipped", "some columns are empty for rows updated after replication began", "return the connector to full ingestion and re-snapshot the table"],
  ["A merge takes longer than its interval", "freshness rises and starts are skipped", "a larger warehouse, or a longer interval with a new budget"],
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

