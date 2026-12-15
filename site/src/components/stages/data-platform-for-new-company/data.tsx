// The tables of the page. The wording is content/claims/g15.md; every credit, TB and dollar is arithmetic from the assumed inputs
// in rules.ts, and every price is an assumed input. Nothing here is run, and no card states a price.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import {
  AD_HOC, AIRFLOW_MONTH, BRONZE_TB, DASHBOARDS, DEV, RAW_TB, SCALE, TABLES_TB, TRANSFORM_HOURS, WAKE_HIGH, WAKE_LOW,
  alwaysOn, billedTb, dollars, feedCredits, monthlyCredits, nightHours, rawDollars, storageDollars, transform, wakesADay, wholeMonth,
} from "./rules";

const n = (v: number) => v.toLocaleString("en-US");
const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const range = (low: number, high: number) => `${n(low)} to ${n(high)}`;

const FEED_LOW = feedCredits(wakesADay(5), WAKE_LOW);
const FEED_HIGH = feedCredits(wakesADay(5), WAKE_HIGH);
const TOTAL_LOW = monthlyCredits(FEED_LOW);
const TOTAL_HIGH = monthlyCredits(FEED_HIGH);
const BILLED = billedTb(TABLES_TB, BRONZE_TB);
const BILLED_10 = billedTb(TABLES_TB * SCALE, BRONZE_TB * SCALE);

export const Size = () => (
  <Rows
    caption="Estimated, assuming three sources and a company of 40 people"
    rows={[
      { quantity: "Raw files", value: `${RAW_TB} TB, and the same again in a second region` },
      { quantity: "Warehouse tables, billed", value: `${TABLES_TB.toFixed(1)} TB stored, ${BILLED} TB billed with the history kept on bronze` },
      { quantity: "Bronze", value: `${BRONZE_TB} TB of the ${TABLES_TB.toFixed(1)} TB, 1 percent changing a day` },
      { quantity: "People", value: "three on data; finance, operations, analysts and one data scientist read" },
      { quantity: "Freshness", value: "operations no more than 15 minutes behind, finance by 08:00" },
    ]}
  />
);

export const Cost = () => (
  <Rows
    caption="Estimated monthly credits, with every warehouse set to Gen1"
    rows={[
      { line: "Change feed, X-Small", "assumed use": `${wakesADay(5)} wakes a day of ${WAKE_LOW} to ${WAKE_HIGH} s`, credits: range(FEED_LOW, FEED_HIGH) },
      { line: "Transform, Small", "assumed use": `${TRANSFORM_HOURS} h a night, 30 nights: ${TRANSFORM_HOURS} x 2 x 30`, credits: n(transform()) },
      { line: "Dashboards, X-Small", "assumed use": "10 h on 22 working days", credits: n(DASHBOARDS) },
      { line: "Ad hoc and dev, X-Small", "assumed use": "3 h and 2 h on 22 days: 66 + 44", credits: n(AD_HOC + DEV) },
      { line: "Credits a month", "assumed use": "the four lines added", credits: range(TOTAL_LOW, TOTAL_HIGH) },
    ]}
  />
);

export const Month = () => (
  <Rows
    caption="Estimated, assuming 3.00 dollars a credit, 23 dollars a TB a month and a managed Airflow environment: dollars a month"
    rows={[
      { line: "Credits", "worked out": `${range(TOTAL_LOW, TOTAL_HIGH)} x 3.00`, dollars: range(dollars(TOTAL_LOW), dollars(TOTAL_HIGH)) },
      { line: "Warehouse tables", "worked out": `${BILLED} TB x 23`, dollars: money(storageDollars(BILLED)) },
      { line: "Raw files, two regions", "worked out": `${RAW_TB * 2} TB x 23`, dollars: money(rawDollars(RAW_TB)) },
      { line: "Managed Airflow", "worked out": "an assumed price", dollars: money(AIRFLOW_MONTH) },
      { line: "Total a month", "worked out": "the four lines added", dollars: `${money(wholeMonth(TOTAL_LOW))} to ${money(wholeMonth(TOTAL_HIGH))}` },
    ]}
  />
);

const FAST = (everyMinutes: number) => {
  const wakes = wakesADay(everyMinutes);
  return { low: feedCredits(wakes, WAKE_LOW), high: feedCredits(wakes, WAKE_HIGH) };
};
const EXTRA_2 = [FAST(2).low - FEED_LOW, FAST(2).high - FEED_HIGH] as const;
const EXTRA_1 = [alwaysOn() - FEED_HIGH, alwaysOn() - FEED_LOW] as const;

export const Feed = () => (
  <Rows
    caption="Estimated, assuming a merge of 30 s and an auto-suspend of 60 s: a change feed every 5, 2 or 1 minute"
    rows={[
      { feed: "Every 5 minutes", "wakes a day": String(wakesADay(5)), "credits a month": range(FEED_LOW, FEED_HIGH), "more than 5 minutes": "none" },
      { feed: "Every 2 minutes", "wakes a day": String(wakesADay(2)), "credits a month": range(FAST(2).low, FAST(2).high), "more than 5 minutes": `${range(...EXTRA_2)} (${range(dollars(EXTRA_2[0]), dollars(EXTRA_2[1]))} dollars)` },
      { feed: "Every minute", "wakes a day": "never suspends", "credits a month": n(alwaysOn()), "more than 5 minutes": `${range(...EXTRA_1)} (${range(dollars(EXTRA_1[0]), dollars(EXTRA_1[1]))} dollars)` },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, assuming run time grows with the data and the build is one chain: now and at 10 times the data"
    rows={[
      { quantity: "Nightly transform", now: `${TRANSFORM_HOURS} h`, "10 times": `${nightHours(TRANSFORM_HOURS, SCALE)} h` },
      { quantity: "Cost of one night", now: `${TRANSFORM_HOURS * 2} credits`, "10 times": `${nightHours(TRANSFORM_HOURS, SCALE) * 2} credits (${dollars(nightHours(TRANSFORM_HOURS, SCALE) * 2)} dollars)` },
      { quantity: "Hours for 30 nights", now: `${30 * TRANSFORM_HOURS} h`, "10 times": `${n(30 * nightHours(TRANSFORM_HOURS, SCALE))} h of a 720 h month` },
      { quantity: "Warehouse tables billed", now: `${BILLED} TB, ${money(storageDollars(BILLED))} dollars`, "10 times": `${BILLED_10} TB, ${money(storageDollars(BILLED_10))} dollars` },
      { quantity: "Raw files, two regions", now: `${RAW_TB * 2} TB, ${n(rawDollars(RAW_TB))} dollars`, "10 times": `${RAW_TB * 2 * SCALE} TB, ${n(rawDollars(RAW_TB * SCALE))} dollars` },
    ]}
  />
);

export const EnvChoices = () => (
  <Rows
    caption="How to split environments in the warehouse"
    rows={[
      { choice: "Schemas in one database", "right when": "one or two developers and nothing sensitive in dev", "does not give": "grants for each environment at database level" },
      { choice: "A database for each environment (ours)", "right when": "a small team; prod and dev must not share grants; dev copies should cost little", "does not give": "separate administrators or a separate bill" },
      { choice: "An account for each environment", "right when": "auditors want separate administrators or bills for prod", "does not give": "cheap copies of prod: data crosses by replication or reload" },
    ]}
  />
);

export const ServiceChoices = () => (
  <Rows
    caption="Service choices, each with the condition that picks it"
    rows={[
      { part: "Warehouse", "our choice": "Snowflake", "right when": "tables and SQL are the main work and the team is small", "instead, when": "a second engine must write: files and engines of your own" },
      { part: "App database feed", "our choice": "Openflow connector, 5-minute merges", "right when": "operations need minutes and deletes must arrive", "instead, when": "a day is enough: a daily or hourly load by updated_at" },
      { part: "Transform", "our choice": "dbt", "right when": "SQL models with tests in one repository", "instead, when": "there is no team to review models: warehouse tasks only" },
      { part: "Orchestrator", "our choice": "Airflow, managed", "right when": "work crosses object storage, the warehouse and dbt, and backfills are routine", "instead, when": "all work is inside the warehouse: its tasks" },
      { part: "Streaming", "our choice": "none on day one", "right when": "no figure is needed in under minutes", "instead, when": "one is: Kafka and a stream job" },
    ]}
  />
);

export const RegionChoices = () => (
  <Rows
    caption="What to do if we lose a region"
    rows={[
      { choice: "Accept it, replicate raw files, drill a rebuild (ours)", "right when": "the business tolerates the drill's measured rebuild time", "does not give": "an RTO below that time" },
      { choice: "Database replication to a second account", "right when": "a read copy in another region has value and a manual rebuild from it fits", "does not give": "a read-write copy: replicas are read-only" },
      { choice: "A failover group (Business Critical)", "right when": "the RTO is shorter than a rebuild", "does not give": "low cost: a second account and a higher edition" },
    ]}
  />
);

export const Roles = () => (
  <Rows
    caption="Roles in the warehouse account"
    rows={[
      { role: "LOADER", "used by": "the loader task and the connector", "can do": "write bronze" },
      { role: "TRANSFORMER", "used by": "the dbt job", "can do": "read bronze, write silver and gold" },
      { role: "ANALYST", "used by": "people, for ad hoc questions", "can do": "read gold, with the rider email masked" },
      { role: "FINANCE_READER", "used by": "people, for daily revenue", "can do": "read gold, and see no rider email" },
      { role: "A read role for each team", "used by": "that team's people", "can do": "read that team's views" },
    ]}
  />
);

export const Objectives = () => (
  <Rows
    caption="Recovery objectives, our design targets"
    rows={[
      { layer: "App database", "recovery point": "5 minutes of log", "recovery time": "a new instance, then a new first copy", drilled: "not yet drilled" },
      { layer: "Raw files", "recovery point": "zero from a version; 15 minutes in the second region for 99.9 percent of objects", "recovery time": "set by the drill", drilled: "not yet drilled" },
      { layer: "Bronze tables", "recovery point": "any state in the last 14 days", "recovery time": "set by the drill", drilled: "not yet drilled" },
      { layer: "Silver and gold tables", "recovery point": "zero: rebuilt from bronze", "recovery time": "8 hours, noticing included", drilled: "not yet drilled" },
      { layer: "Code, Airflow state, keys", "recovery point": "the last release; Airflow run history is lost", "recovery time": "a deploy; a key is never deleted", drilled: "not yet drilled" },
    ]}
  />
);

const BROKEN = [
  ["A setting in prod was changed by hand", "the nightly compare of live settings with the files lists it", "the next deploy restores the files, and the person who changed it opens a change"],
  ["The deploy stops between infrastructure and code", "the release id row still shows the old release", "rerun the same commit; the objects already applied are found there and skipped"],
  ["The monitors tell nobody", "a spend alert never arrived: the notification list is empty or off, or the monitor has no credit quota", "set a quota near each warehouse's normal day, turn notifications on and fill the list, then test with a low threshold on one warehouse"],
  ["The only copy of raw files is replicated corruption", "a replica holds the same wrong file", "recover an earlier version from the source bucket; never rely on replication alone"],
  ["A backup was never restored", "the drill date is empty", "run the drill, record the minutes and set the RTO from them"],
  ["A key was deleted", "reads fail and the data cannot be decrypted", "none for that key's data: disable keys, never delete them"],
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
