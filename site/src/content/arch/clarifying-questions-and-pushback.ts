// Q2 production board. Our design from content/claims/q2.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "clarifying-questions-and-pushback",
  workflow: [
    { icon: "person", title: "Ask what changes the design" },
    { icon: "snowflake", title: "Draw from the answers" },
    { icon: "job", title: "Walk each challenge" },
    { icon: "alert", title: "Check the number" },
  ],
  scale: "A small chain that only needs the numbers next morning needs a nightly job and no stream.",
  endsOnNodes: true,
  tiers: [
    { label: "Shops", nodes: ["tills", "api"] },
    { label: "Landed", nodes: ["raw", "totals"] },
    { label: "Checks", nodes: ["recon", "alert"] },
    { label: "Load", nodes: ["task", "sales"] },
    { label: "Managers", nodes: ["reportapi", "web"] },
  ],
  nodes: [
    { id: "tills", icon: "device", name: "Till app", role: "sales and totals", job: "Send each sale with its till id, sale number and version, and each day's total with a version, the total only after its sales are acknowledged. Keep both until the API acknowledges them.", at: [0, 0], cards: ["snowflake--merge-insert-source-duplicates"] },
    { id: "api", icon: "api", name: "Sales API", role: "takes and loads", job: "Its loader appends every accepted record with a received time and a unique ingest id, and acknowledges after that write commits.", at: [1, 0], cards: ["snowflake--stream-append-only-type"] },
    { id: "raw", icon: "snowflake", name: "Raw sales table", role: "Snowflake table", job: "Holds every accepted record, appended only. An append-only stream marks the new ones.", at: [2, 0], cards: ["snowflake--stream-append-only-type"] },
    { id: "task", icon: "snowflake", name: "Load task", role: "one MERGE", job: "A scheduled Snowflake task reads the stream and keeps one row per sale; a repeat adds no second sale and an older version never replaces a newer one.", at: [3, 0], cards: ["snowflake--stream-advance-on-commit", "snowflake--task-one-instance-skips"] },
    { id: "sales", icon: "snowflake", name: "Sales table", role: "one row a sale", job: "Holds one row for each sale.", at: [4, 0], cards: ["snowflake--merge-multiple-source-error"] },
    { id: "reportapi", icon: "api", name: "Reporting API", role: "totals by shop", job: "Starts from the kept list of shops, tills and current regions, for the business date asked for, so a shop with no sales shows nothing received. Gives the time the totals are as of.", at: [5, 0], cards: ["snowflake--read-committed-statement-view"] },
    { id: "web", icon: "web", name: "Manager web app", role: "the reader", job: "Shows totals, the as-of time and the shops with nothing received.", at: [6, 0], cards: ["snowflake--read-committed-statement-view"] },
    { id: "totals", icon: "snowflake", name: "Day-totals table", role: "Snowflake table", job: "Holds each till's own total for each day, appended only, written by the API's loader.", at: [2, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "recon", icon: "job", name: "Reconciliation task", role: "compares", job: "For each listed till and business date, compares the highest version of its day total with the loaded total, after a later load run. Flags a mismatch or a missing total.", at: [4, 1], cards: ["snowflake--task-one-instance-skips"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Tells the person who releases payments which till-days to hold, and reports the age of the last successful load from the task's run history.", at: [5, 1], cards: ["snowflake--task-suspend-after-failures"] },
  ],
  edges: [
    { from: "tills", to: "api", kind: "data" },
    { from: "api", to: "raw", kind: "data" },
    { from: "api", to: "totals", kind: "data" },
    { from: "raw", to: "task", kind: "data" },
    { from: "task", to: "sales", kind: "data" },
    { from: "sales", to: "reportapi", kind: "data" },
    { from: "reportapi", to: "web", kind: "data" },
    { from: "totals", to: "recon", kind: "data" },
    { from: "sales", to: "recon", kind: "data" },
    { from: "recon", to: "alert", kind: "control" },
  ],
};

export default topic;
