// The tables and failures of the page. Wording is content/claims/g8.md. The readings are typed by hand and labelled
// simulated; the sums, hours and bands are computed from them in scenes.ts.
import Link from "next/link";
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { Simulated } from "@/components/proto/readouts/simulated";
import {
  ATTRIBUTED, EXTRA, EXTRA_COST, HOURS, IDLE, PRICE, RATE, RISE, SERVERLESS_TOTAL, TAGS, TAG_RISE, TOTAL, WAREHOUSES, WAREHOUSE_TOTAL, WHOLE_DAYS, band, credits, fmt,
} from "./scenes";

const T = WAREHOUSES.TRANSFORM_WH;
const per = (p: readonly [number, number], at: 0 | 1) => credits(p[at]);

export const Blast = () => (
  <Rows
    stack={false}
    caption={`Size estimate, assuming $${PRICE}.00 a credit, for arithmetic only`}
    rows={[
      { quantity: "Extra credits a day", value: `${credits(RISE)} (${credits(TOTAL[1])} - ${credits(TOTAL[0])})` },
      { quantity: "Whole days, 12 to 29 November", value: String(WHOLE_DAYS) },
      { quantity: "Extra credits so far", value: `${fmt(EXTRA)} (${WHOLE_DAYS} x ${credits(RISE)})` },
      { quantity: "Extra cost so far", value: `$${fmt(EXTRA_COST)} (${fmt(EXTRA)} x $${PRICE}.00)` },
    ]}
  />
);

export const FirstLook = () => (
  <>
    <Simulated />
    <Rows
      caption="Readings for 11 and 29 November, in the order we read them"
      rows={[
        {
          reading: "By service",
          "11 to 29 November": `warehouses ${per(WAREHOUSE_TOTAL, 0)} to ${per(WAREHOUSE_TOTAL, 1)}, serverless ${per(SERVERLESS_TOTAL, 0)} to ${per(SERVERLESS_TOTAL, 1)}`,
        },
        {
          reading: "By warehouse",
          "11 to 29 November": `LOAD_WH ${per(WAREHOUSES.LOAD_WH, 0)} to ${per(WAREHOUSES.LOAD_WH, 1)}, TRANSFORM_WH ${per(T, 0)} to ${per(T, 1)}, BI_WH ${per(WAREHOUSES.BI_WH, 0)} to ${per(WAREHOUSES.BI_WH, 1)}`,
        },
        { reading: "Rate: size and generation", "11 to 29 November": "Large, Gen1, one cluster, on both days" },
        {
          reading: "Idle: compute credits minus attributed",
          "11 to 29 November": `${per(T, 0)} - ${per(ATTRIBUTED, 0)} = ${per(IDLE, 0)}, then ${per(T, 1)} - ${per(ATTRIBUTED, 1)} = ${per(IDLE, 1)}`,
        },
        {
          reading: `Hours: credits / ${RATE.Large} an hour`,
          "11 to 29 November": `${per(T, 0)} / ${RATE.Large} = ${credits(HOURS[0])}, then ${per(T, 1)} / ${RATE.Large} = ${credits(HOURS[1])}`,
        },
      ]}
    />
  </>
);

export const Tags = () => (
  <>
    <Simulated />
    <Rows
      caption="Attributed credits per query tag on TRANSFORM_WH"
      rows={TAGS.map(([tag, pair], i) => ({
        tag: i === TAGS.length - 1 ? "17 other models and the default tag" : tag,
        "11 to 29 November": `${credits(pair[0])} to ${credits(pair[1])} (${i < TAG_RISE.length ? "+" : ""}${credits(i < TAG_RISE.length ? TAG_RISE[i][1] : 0)})`,
      }))}
    />
  </>
);
export const Causes = () => (
  <>
    <Rows
      caption="Four causes that move a warehouse's own bill, in the order we weigh them"
      rows={[
        { cause: "Hours: more or longer work", "the one check": "attributed credits per query tag, and hours = credits / rate", "in this incident": "yes: three tags, hours 1.5 to 5.0" },
        { cause: "Rate: size or generation", "the one check": "the size in query history before and after; the generation in the infrastructure repository's history", "in this incident": "no: Large, Gen1 on both days" },
        { cause: "Clusters: scaled out", "the one check": "the cluster number of statements in query history; credits against size x clusters", "in this incident": "no: one cluster" },
        { cause: "Idle: running with no work", "the one check": "compute credits used minus credits attributed", "in this incident": "no: 0.9 and 0.9" },
      ]}
    />
    <Rows
      caption="Two causes outside a warehouse's hours"
      rows={[
        { cause: "Serverless spend", "the one check": "credits per service type: clustering, a materialized view, Snowpipe, a task", "in this incident": "no: 1.0 and 1.0" },
        { cause: "A price or plan change", "the one check": "credits flat, invoice up", "in this incident": "no: credits doubled" },
      ]}
    />
  </>
);

export const Ways = () => (
  <Rows
    caption="Four ways out, and when each is right"
    rows={[
      { way: "Remove the cause (the flag)", "right when": "the readings name one change", trap: "the same change comes back unless a second guard exists" },
      { way: "Shrink the warehouse", "right when": "the driver is the rate (idle or an oversize) and queries have headroom", trap: "the rate halves per step but the hours may not; here the work is the driver" },
      { way: "Suspend or cap with a monitor", "right when": "the spend has no consumer at all", trap: "the nightly build stops either way, and the warehouse cannot resume until the next interval or a raised quota" },
      { way: "Shorten auto-suspend", "right when": "the idle share is large", trap: "a poll more often than the auto-suspend period keeps the warehouse up all day; remove or slow the poll first" },
    ]}
  />
);

const baseline = (tag: string) => TAGS.find(([name]) => name === tag)![1][0];
export const Bands = () => (
  <Rows
    caption="Pass bands for each of the next two nights: within 10% of the baseline"
    rows={[
      { what: "TRANSFORM_WH hours", baseline: credits(HOURS[0]), "pass band": band(HOURS[0]) },
      { what: "fct_rides credits", baseline: credits(baseline("fct_rides")), "pass band": band(baseline("fct_rides")) },
      { what: "fct_payments credits", baseline: credits(baseline("fct_payments")), "pass band": band(baseline("fct_payments")) },
      { what: "fct_station_hours credits", baseline: credits(baseline("fct_station_hours")), "pass band": band(baseline("fct_station_hours")) },
      { what: "Daily credits, all services", baseline: credits(TOTAL[0]), "pass band": band(TOTAL[0]) },
    ]}
  />
);

const BROKEN = [
  ["The day was read too early", "the day's credits keep rising through the morning, and the per-tag view shows less than the warehouse view", "wait 9 hours after the day ends and compare whole days only"],
  ["Idle time is blamed on a query", "per-tag credits sum below the warehouse total by the idle credits, and queries of about 100 milliseconds or less leave a small gap too", "read the idle credits separately: compute credits used minus credits attributed"],
  ["Only the command was fixed", "the flag returns in a later change and the three models rebuild again", "the model setting overrides the flag, so set it as well"],
  ["A monitor set to suspend stops the build", "the nightly run is cut mid-model (Suspend Immediately) or its next models never start (Suspend), and the dashboards are stale", "Notify first, and suspend only a warehouse with no consumer"],
  ["Serverless spend rises with no monitor on it", "credits per service type show an auto clustering row climbing", "put a budget on serverless and look at the table's change rate"],
  ["Credits are read as dollars", "finance's figure differs from the invoice", "the invoice is the authority, because the credit total alone does not give the amount charged"],
] as const;

export const Faults = () => (
  <>
    {BROKEN.map(([what, notice, repair], i) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}.</p>
        <p>
          Repair: {repair}
          {i === 4 && (
            <>
              ; <Link href="/concepts/warehouse-storage-pruning/">Warehouse layout and pruning</Link> covers auto clustering credits
            </>
          )}
          .
        </p>
      </Reveal>
    ))}
  </>
);
