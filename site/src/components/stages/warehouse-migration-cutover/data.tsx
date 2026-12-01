// The tables of the page. The wording is content/claims/j2.md; every figure is arithmetic from the assumed inputs in rules.ts.
// Nothing is run: the figures are typed by hand as a simulation, and each is worded "Estimated, assuming ...".
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import {
  bytesOf, CUSTOMERS, credits, dualRunCost, FILES_PER_BATCH, fileMb, historyCredits, nightCost, nightCredits, orderRows, PER_DAY, DAYS, PRICE, r2,
  readSeconds, REGIONS, ROW_BYTES, warmCompareCost, warmInstanceCost, weeklyCompareRows, wholeCost,
} from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rows = orderRows(PER_DAY, DAYS);
const total = bytesOf(rows, ROW_BYTES);
const day = bytesOf(PER_DAY, ROW_BYTES);

export const Sizes = () => (
  <Rows
    caption="Estimated, assuming 500,000 orders a day for 730 days, 120 bytes a row and 5 to 1 compression in Snowflake"
    rows={[
      { quantity: "Order rows", working: "500,000 x 730", result: count(rows) },
      { quantity: "Bytes of orders", working: "365,000,000 x 120", result: `${count(total)} B, ${total / 1e9} GB` },
      { quantity: "One day", working: "500,000 x 120", result: `${count(day)} B, ${day / 1e6} MB` },
      { quantity: "One hourly file", working: "60 MB / 24", result: `${fileMb(day, FILES_PER_BATCH)} MB` },
      { quantity: "In Snowflake, compressed", working: "43.8 GB / 5", result: `${total / 5 / 1e9} GB` },
    ]}
  />
);

export const Cost = () => (
  <Rows
    caption="Estimated, assuming X-Small is 1 credit an hour and Medium 4, each run billed one minute more, and 3.00 a credit"
    rows={[
      { step: "Load, X-Small, 10 minutes", working: "1 x (10 + 1) / 60", credits: credits(1, 10).toFixed(4) },
      { step: "Build, Medium, 25 minutes", working: "4 x (25 + 1) / 60", credits: credits(4, 25).toFixed(4) },
      { step: "Compare, X-Small, 5 minutes", working: "1 x (5 + 1) / 60", credits: credits(1, 5).toFixed(1) },
      { step: "One night", working: "0.1833 + 1.7333 + 0.1", credits: nightCredits().toFixed(4) },
      { step: "In money", working: "2.0167 x 3.00", credits: money(nightCost()) },
    ]}
  />
);

export const Whole = () => (
  <Rows
    caption="Estimated, assuming 38 dual-run nights, a Large history load, 40 warm nights and a 900.00 a month old instance"
    rows={[
      { part: "Dual-run", working: "6.05 x 38", cost: money(dualRunCost(38)) },
      { part: "History, Large for 1 hour and 2", working: "(8 x 1 + 8 x 2) x 3.00", cost: money(historyCredits() * PRICE) },
      { part: "Old instance, kept warm", working: "40 / 30 x 900.00", cost: money(warmInstanceCost(40, 900)) },
      { part: "Compare while warm", working: "40 x 0.1 x 3.00", cost: money(warmCompareCost(40)) },
      { part: "Extra for the migration", working: "229.90 + 72.00 + 1,200.00 + 12.00", cost: money(wholeCost(dualRunCost(38), historyCredits() * PRICE, warmInstanceCost(40, 900), warmCompareCost(40))) },
    ]}
  />
);

export const Ladder = () => (
  <Rows
    caption="What the compare reads: the 8 days of the window each night, and all 730 days each Sunday"
    rows={[
      { table: "fct_orders", "each night": "per day and region, 160 groups: rows, distinct ids, sums of cents, 5 status counts, shipping_km", "each Sunday": "14,600 groups" },
      { table: "daily_revenue", "each night": "the same 160 rows, keyed on day and region, every measure", "each Sunday": "all 14,600 rows" },
      { table: "customer_lifetime_value", "each night": "its row count and sums of orders and revenue_cents", "each Sunday": "a keyed diff of 2,000,000 customers" },
    ]}
  />
);

export const States = () => (
  <Rows
    caption="The state of one day after a compare, and what changes it"
    rows={[
      { state: "provisional", means: "equal now, but a later batch can still change the day", "changes when": "the batch of its day plus 7 is compared: matched" },
      { state: "matched", means: "equal when its window closed", "changes when": "a Sunday compare or a correction batch's compare finds a difference: mismatch, and an alert" },
      { state: "mismatch", means: "a difference that nobody has accepted", "changes when": "it matches again, or a person accepts the rows" },
      { state: "accepted", means: "every differing row is recorded with the same key and values", "changes when": "a row or a value differs from the record: mismatch" },
      { state: "unpaired", means: "the two sides were on different batches", "changes when": "no day state is written; two nights in a row alert" },
    ]}
  />
);

export const Tables = () => (
  <Rows
    caption="What each control table holds, who writes it and where it lives"
    rows={[
      { table: "serving_source", holds: "the pointer: source, changed_by, from_batch and a version", "written by": "cutover tool", "lives in": "shop database" },
      { table: "cutover_log", holds: "one row for each pointer change, unique on version", "written by": "cutover tool", "lives in": "shop database" },
      { table: "accepted_differences", holds: "rows a named person accepted, with the reason", "written by": "cutover tool", "lives in": "shop database" },
      { table: "recon", holds: "old_agg, new_agg, old_orders and results, for each run id", "written by": "reconcile job", "lives in": "Snowflake" },
      { table: "cutover_signoff", holds: "the two sign-offs, each naming its compare run", "written by": "cutover tool", "lives in": "shop database" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Four ways to move, and what each does not give"
    rows={[
      { choice: "Dual-run with a gate (ours)", "right when": "readers must not see a wrong number and both sides can read one input", "does not give": "a cheap move: 6.05 a night and a warm old instance" },
      { choice: "Big bang after tests on a copy", "right when": "the dashboards can be down a night and a wrong number can be fixed by morning", "does not give": "protection from a wrong number reaching a reader" },
      { choice: "One dashboard at a time", "right when": "the dashboards read different tables, so each can move alone", "does not give": "a shortcut: each needs its own pointer and compare" },
      { choice: "No dual-run at all", "right when": "the old side can no longer finish its night", "does not give": "any proof that the two sides agree" },
    ]}
  />
);

const weekMinutes = readSeconds(weeklyCompareRows(rows, DAYS * REGIONS, CUSTOMERS), 100_000) / 60;

export const Limits = () => (
  <Rows
    caption="Estimated, assuming the old job and the compare grow in step with volume, the times at which each limit first fails"
    rows={[
      { limit: "Compare starts at 03:00", working: "120 / 90", "fails at": "1.33 times", fix: "start it when the old job succeeds" },
      { limit: "Sunday: old night and weekly compare", working: `300 / (90 + ${r2(weekMinutes).toFixed(1)})`, "fails at": `${(300 / (90 + weekMinutes)).toFixed(2)} times`, fix: "compare closed months once, then changed slices" },
      { limit: "The old job's night alone", working: "300 / 90", "fails at": "3.33 times", fix: "migrate before about 3 times" },
      { limit: "History 100 times larger", working: "25.3 / 3.5", "fails at": "7.2, so 8 nights", fix: "export in slices, each its own snapshot" },
    ]}
  />
);

const BROKEN = [
  ["The two sides read different inputs", "differences with no pattern, on orders that the next night's batch carries as changed, and different every night", "finish the one input change and compare again; the changed job first runs beside the live one for 7 nights"],
  ["The day is cut in different zones", "every day is off by the same few orders, one day higher and the next lower, and the keyed diff lists orders near midnight UTC", "name UTC in both expressions and rebuild the window"],
  ["A ratio is divided on each side", "the ratio differs in the decimals while the numerator and the denominator match", "stop dividing in the warehouses; the dashboard API divides once, from the two numbers"],
  ["The windows differ: 3 days on the new side, 8 on the old", "a refund of an order placed 3 to 7 days earlier is missing on the new side; the counts are equal and the sums are not", "widen the new window and rebuild; the day settles after the next window closes"],
  ["One side is late, so the compare sees two batches", "an unpaired run, no day state and no growth in the streak of clean nights", "wait for the late side; two nights in a row page the on-call engineer"],
  ["The compare reads a side while it publishes", "the batch id before and after the aggregates differs, so the run is dropped", "rerun the compare after the publish"],
  ["A float sum differs in its last digits", "the shipping_km sum of one group differs although both sides cast to 3 decimals, and the keyed diff lists a few rows on a rounding tie", "a person accepts those rows, never the total, with the reason"],
  ["Both sides share a wrong rule", "everything matches and finance's own figure for a day does not", "the finance owner reads three days before the gate; fix the rule in both sides and let the day settle again"],
  ["Two operators try the cutover together", "one tool reports already switched and changes no row, and there is one cutover_log row", "none: read cutover_log"],
  ["The first dashboard query after the cutover is slow", "the tile 95th percentile is over the limit at 06:00 while the bytes scanned are normal", "keep the dashboards' warehouse up and warm it at 05:55; if the limit still fails, go back"],
  ["A rollback finds the old side behind", "the tool refuses, because the old side's live batch is older than the new side's", "replay the missed batches on the old side, compare, then flip"],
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
