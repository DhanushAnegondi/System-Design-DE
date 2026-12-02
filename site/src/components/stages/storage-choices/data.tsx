// The page's tables: the side-by-side summary, the sizes computed in rules.ts and the six failures.
import { Rows } from "@/components/page/data-blocks";
import { count, SIZES } from "./rules";

const COMPARE = [
  ["Sell one seat", "unique rule and a transaction", "condition on a known key", "possible; not our pick", "not used (ours)"],
  ["Session by id", "index", "one item by key, eventual", "index", "not for this (ours)"],
  ["Event page", "jsonb column", "one item up to 400 KB", "one document", "not for pages (ours)"],
  ["Report, 3 years", "whole rows, on the selling table", "a Scan", "the collection", "the columns it needs"],
] as const;

export const Compare = () => (
  <Rows
    caption="The same four questions, side by side"
    rows={COMPARE.map(([question, postgres, dynamo, document, snowflake]) => ({ question, PostgreSQL: postgres, DynamoDB: dynamo, DocumentDB: document, "Snowflake standard": snowflake }))}
  />
);

export const SizeReport = () => (
  <Rows
    caption="The report, estimated assuming 20,000,000 tickets of 500 bytes"
    rows={[
      { quantity: "The 3 values it needs, 8 bytes each", estimated: `${SIZES.neededMB} MB` },
      { quantity: "The whole ticket rows", estimated: `${SIZES.wholeGB} GB` },
      { quantity: "One eventually consistent DynamoDB Scan, read units", estimated: `about ${count(SIZES.scanUnits)}` },
    ]}
  />
);

export const SizeLoad = () => (
  <Rows
    caption="Sessions and the nightly copy, estimated from assumed rates"
    rows={[
      { quantity: "Session read units a second", estimated: `${count(SIZES.sessionsUnits)} (strong: ${count(SIZES.sessionsStrong)})` },
      { quantity: "Partitions' worth of reads", estimated: `at least ${SIZES.sessionPartitions}` },
      { quantity: `Nightly copy of ${SIZES.wholeGB} GB`, estimated: `${SIZES.copySeconds} seconds` },
      { quantity: `Copy of ${SIZES.tenGB} GB (10 times)`, estimated: `about ${SIZES.tenMinutes} minutes` },
    ]}
  />
);

type Failure = readonly [failure: string, notice: string, repair: string];

const breaks = (caption: string, failures: readonly Failure[]) => <Rows caption={caption} rows={failures.map(([failure, notice, repair]) => ({ failure, "you notice": notice, "you repair": repair }))} />;

export const BreaksStores = () =>
  breaks("What breaks while selling and looking up", [
    ["New question with no key (DynamoDB)", "a high ScannedCount with a small Count", "add a global secondary index (eventually consistent), or answer it from another store"],
    ["Missing index (DocumentDB)", "COLLSCAN in explain", "add the index, after weighing what it costs each write"],
    ["Expired session still readable", "a request with an expired session is accepted", "check the expiry on every read"],
  ]);

export const BreaksCopy = () =>
  breaks("What breaks around the report", [
    ["Report on the selling database", "slow bookings while it runs; PostgreSQL's explain shows a sequential scan", "move the report to the copy"],
    ["Copy failed", "\"data as of\" is older than a day, and the job alerts", "run the job again"],
    ["Doubled rows in the copy", "a check finds a ticket id counted more than once", "rerun the full copy, which replaces all rows"],
  ]);
