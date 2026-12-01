// D5 production board. Our design from content/claims/d5.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "freshness-volume-anomaly-checks",
  workflow: [
    { icon: "job", title: "Write the expectation" },
    { icon: "job", title: "Load and log a run" },
    { icon: "job", title: "Judge each day" },
    { icon: "alert", title: "Tell a person" },
  ],
  scale: "A small team can keep the expectations and run rows in one table each, run the checker from a scheduled script each morning after the due time, and send one message a day.",
  endsOnNodes: true,
  tiers: [
    // Order is the phone's top-to-bottom order: the planning tier sits beside the load, so each arrow joins a neighbour.
    { label: "Source", nodes: ["files"] },
    { label: "Load", nodes: ["loader"] },
    { label: "Plan", nodes: ["scheduler", "expect"] },
    { label: "Warehouse", nodes: ["warehouse"] },
    { label: "Check", nodes: ["checker", "results"] },
    { label: "Watch", nodes: ["alert"] },
  ],
  nodes: [
    { id: "files", icon: "store", name: "Ride files", role: "nightly export", job: "Hold one day of rides, exported each night. A correction arrives as a new file for the same day. On S3, a read right after a write gets the new file.", at: [0, 1], cards: ["aws--s3-strong-read-after-write"] },
    { id: "loader", icon: "job", name: "Load job", role: "rides and a run row", job: "Reads the file, stores the rides, then writes a run row. A success row carries its row count.", at: [1, 1], cards: ["snowflake--not-null-and-check-enforced"] },
    { id: "scheduler", icon: "job", name: "Scheduler job", role: "starts the load", job: "Starts the load each night. A load it never starts raises no failure, so nothing here can say the day is missing.", at: [1, 2], cards: ["airflow--callbacks-worker-only"] },
    { id: "expect", icon: "job", name: "Expectation job", role: "due times, ahead", job: "Writes one row for each feed and day ahead: the day and the time it is due. With no expectation there is nothing to check, as in dbt with no limit set.", at: [2, 2], cards: ["dbt--freshness-neither-not-checked"] },
    { id: "warehouse", icon: "database", name: "Warehouse", role: "rides, runs, expectations", job: "Holds the rides, the run rows and the expectations. Keys are declared, but standard Snowflake tables do not enforce them.", at: [2, 1], cards: ["snowflake--constraints-not-enforced"] },
    { id: "checker", icon: "job", name: "Check job", role: "own timer", job: "Reads expectations and run rows at a stated time, on its own timer, and writes a verdict for each day. An even count takes a value between the middle two.", at: [3, 1], cards: ["postgres--pg16-percentile-cont-interpolates"] },
    { id: "results", icon: "database", name: "Verdict table", role: "one row a day", job: "Each verdict with the numbers and the time it used. A day with no run keeps an empty count, as max and sum over no rows give NULL. No expectation, no row.", at: [4, 1], cards: ["postgres--pg16-aggregates-null-on-no-rows"] },
    { id: "alert", icon: "alert", name: "Alert job", role: "pages a person", job: "Reads the verdicts and pages someone. Its due time comes from the expectation, not from average runtime.", at: [5, 1], cards: ["airflow--deadline-average-runtime-needs-history"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "files", to: "loader", kind: "data" },
    { from: "scheduler", to: "loader", kind: "schedule" },
    { from: "loader", to: "warehouse", kind: "data" },
    { from: "expect", to: "warehouse", kind: "data" },
    { from: "warehouse", to: "checker", kind: "data" },
    { from: "checker", to: "results", kind: "data" },
    { from: "results", to: "alert", kind: "control" },
  ],
};

export default topic;
