// The lesson's tables and worked answers. Numbers are arithmetic from stated assumptions (content/claims/q2.md).
// Decimal units: 1 MB = 1,000,000 bytes; a day has 86,400 seconds.
import { Rows } from "@/components/page/data-blocks";

const CHAIN = { shops: 400, salesPerShop: 1000, openHours: 12, saleBytes: 1000, peakFactor: 5 };
const SECONDS = 86_400;

const n = (value: number) => Math.round(value).toLocaleString("en-US");
const one = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

const salesADay = CHAIN.shops * CHAIN.salesPerShop;
const openAverage = salesADay / (CHAIN.openHours * 3600);
const mbADay = (salesADay * CHAIN.saleBytes) / 1e6;

export const Assumed = () => {
  const row = (input: string, value: string) => ({ Input: input, "We assume": value });
  return (
    <Rows
      stack={false}
      caption="What we assume"
      rows={[
        row("Shops", n(CHAIN.shops)),
        row("Sales a shop a day", n(CHAIN.salesPerShop)),
        row("Open each day", `${CHAIN.openHours} hours`),
        row("One sale record", `${n(CHAIN.saleBytes)} bytes`),
        row("Busiest second", `${CHAIN.peakFactor} times the open-hours average`),
      ]}
    />
  );
};

export const Volume = () => {
  const row = (quantity: string, result: string, how: string) => ({ Quantity: quantity, Result: result, How: how });
  return (
    <Rows
      caption="What follows from it"
      rows={[
        row("Sales a day", n(salesADay), `${n(CHAIN.shops)} shops x ${n(CHAIN.salesPerShop)}`),
        row("A second, over 24 hours", `about ${one(salesADay / SECONDS)}`, `${n(salesADay)} / ${n(SECONDS)}`),
        row("A second, over open hours", `about ${one(openAverage)}`, `${n(salesADay)} / ${n(CHAIN.openHours * 3600)}`),
        row("Busiest second", `about ${n(openAverage * CHAIN.peakFactor)}`, `open-hours average x ${CHAIN.peakFactor}`),
        row("Storage", `${n(mbADay)} MB a day; about ${n((mbADay * 1095) / 1000)} GB`, "1,095 days (3 years), before compression and copies"),
      ]}
    />
  );
};

const BUDGET = [
  ["The till sends the sale", "within", 60],
  ["The load into the warehouse", "takes", 60],
  ["The task waits for its next run", "up to", 60],
  ["The task runs", "takes", 60],
] as const;
const LIMIT = 300;
const spent = BUDGET.reduce((total, [, , seconds]) => total + seconds, 0);

export const Budget = () => (
  <>
    <Rows
      stack={false}
      caption="A 5 minute budget (assumed)"
      rows={[
        ...BUDGET.map(([part, how, seconds]) => ({ Part: part, Time: `${how === "up to" ? "up to " : ""}${seconds} s` })),
        { Part: "Total", Time: `${spent} s` },
      ]}
    />
    <p>
      That is {spent} s of {LIMIT} s, so {LIMIT - spent} s spare. These are assumptions: measure each part before you promise 5 minutes.
    </p>
  </>
);

export const HundredTimes = () => (
  <p>
    At 100 times that is {n(salesADay * 100)} sales a day, about {n((salesADay * 100) / SECONDS)} a second on average, about {n(openAverage * CHAIN.peakFactor * 100)} at the busiest second if the day keeps its shape, and {n((mbADay * 100) / 1000)} GB a day. Redo the sizing before anything else. Our estimate of what to test first: whether the intake and the load task still keep within their minute at that busiest rate, with no skipped runs. The freshness answer, the sale key (till id and sale number) and the version rule do not change.
  </p>
);

export const FollowUps = () => {
  const row = (challenge: string, strong: string, weak: string) => ({ Challenge: challenge, "Strong answer": strong, "Weak answer": weak });
  return (
    <Rows
      caption="What the interviewer asks next"
      rows={[
        row("“What if it runs twice?”", "Names the sale key, the version rule, and when the stream position moves.", "“It is idempotent.”"),
        row("“Why not Kafka?”", "Names the reader and the deadline that would need it.", "“Kafka is more scalable.”"),
        row("“Your volume is wrong by 100.”", "Redoes the arithmetic and says what changes and what does not.", "Defends the number."),
        row("“Are you sure?”", "Says which assumption the answer rests on and how to test it.", "“Yes.”"),
        row("“I disagree.”", "“Which case worries you?” Then walks that case.", "Gives in at once, or repeats the same words."),
      ]}
    />
  );
};

// The practice inputs are the questions' own; the answers are worked here.
export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  const gyms = { count: 200, scans: 600, openHours: 16 };
  const scans = gyms.count * gyms.scans;
  if (only === 1) {
    return (
      <ul>
        <li>How old may the “daily visits” number be? Seconds: process each scan as it comes. Next day: a nightly job.</li>
        <li>Can a scan be removed after it is sent? No: add each scan id once. Yes: one row per scan id, with versions.</li>
        <li>When a member changes plan, does last month&apos;s report by plan change? Yes: keep the current plan only. No: keep the plan history.</li>
      </ul>
    );
  }
  if (only === 2) {
    return (
      <p>
        {n(gyms.count)} x {n(gyms.scans)} = {n(scans)} scans a day. Over 24 hours that is about {one(scans / SECONDS)} a second ({n(scans)} / {n(SECONDS)}). Over the {gyms.openHours} open hours it is about {one(scans / (gyms.openHours * 3600))} a second ({n(scans)} / {n(gyms.openHours * 3600)}).
      </p>
    );
  }
  if (only === 3) {
    return (
      <ul>
        <li>
          <strong>Case:</strong> the rows are saved but the progress marker is not, so scans 1 to 500 are read again.
        </li>
        <li>
          <strong>Walk:</strong> the load appends them, so each lands in the report table twice.
        </li>
        <li>
          <strong>Verdict:</strong> it breaks.
        </li>
        <li>
          <strong>Repair:</strong> give each scan an id that is unique across all desks and stays the same on a resend. Then keep one row per scan id: pick one row per id inside the batch, and insert it only if the id is not in the table. The cost is a lookup on every load. This assumes one load runs at a time; then a rerun adds nothing.
        </li>
        <li>
          If the load read a Snowflake stream in that one statement, the stream position would also move only on commit. The id rule is still needed, because a desk may send a scan twice.
        </li>
      </ul>
    );
  }
  if (only === 4) {
    return (
      <p>
        At 12:00 it should say “nothing received since 09:00”, not zero visitors. At 18:00 every scan from the 09:00 to 17:00 outage is counted at the time it was scanned, if the load uses the scan time to pick the day and the scan id to catch repeats.
      </p>
    );
  }
  const more = scans * 100;
  return (
    <p>
      The arithmetic first: {n(more)} scans a day, about {n(more / SECONDS)} a second on average. Then load-test the intake and the load at the new busiest rate: do they still finish in time? The keys and the freshness answer stay.
    </p>
  );
}
