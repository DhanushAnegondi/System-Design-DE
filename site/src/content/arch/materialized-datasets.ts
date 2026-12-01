// P27 production board. Our design from content/claims/p27.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "materialized-datasets",
  workflow: [
    { icon: "api", title: "Write a ride" },
    { icon: "postgres", title: "Mark the day" },
    { icon: "job", title: "Redo that day" },
    { icon: "web", title: "Show the age" },
  ],
  scale: "A small setup needs less: one materialized view, refreshed concurrently by one scheduled job.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "api"] },
    { label: "Store", nodes: ["db"] },
    // The slot order is the phone's, left to right: with check first, no wire crosses it (the page test checks).
    { label: "Jobs", nodes: ["check", "job", "rebuild"] },
    { label: "Readers", nodes: ["report", "ops"] },
  ],
  nodes: [
    { id: "rider", icon: "web", name: "Rider app", role: "finished rides", job: "Sends each finished ride.", at: [0, 0], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "api", icon: "api", name: "Ride API", role: "one transaction", job: "Writes the ride. A trigger adds its change mark in the same transaction.", at: [1, 0], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "db", icon: "postgres", name: "App database", role: "rides and summary", job: "Holds the rides, the change marks, the daily summary and the time each summary is current to.", at: [2, 0], cards: ["postgres--pg16-view-not-materialized"] },
    { id: "job", icon: "job", name: "Summary job", role: "changed days", job: "Takes an advisory lock, claims the marks, redoes those days and sets the as-of time, all in one transaction.", at: [3, 1], cards: ["postgres--pg16-advisory-xact-lock-waits"] },
    { id: "rebuild", icon: "job", name: "Rebuild job", role: "all days", job: "Takes the same lock, claims all marks and recomputes every day.", at: [4, 1], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts", job: "Reads only: alerts on an old as-of time, an old waiting mark, or a day that differs with no mark.", at: [2, 1], cards: ["postgres--pg16-truncate-skips-delete-triggers"] },
    { id: "report", icon: "api", name: "Report API", role: "totals and age", job: "Reads the daily totals and the as-of time from the summary.", at: [3, 0], cards: ["postgres--materialized-view-not-current"] },
    { id: "ops", icon: "web", name: "Operations app", role: "daily screen", job: "Shows rides and revenue per day, with as of, and writes nothing.", at: [4, 0], cards: ["postgres--pg16-matview-not-current"] },
  ],
  edges: [
    { from: "rider", to: "api", label: "ride", kind: "data" },
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "report", kind: "data" },
    { from: "report", to: "ops", kind: "data" },
    { from: "job", to: "db", kind: "data" },
    { from: "rebuild", to: "db", kind: "data" },
    { from: "db", to: "check", kind: "control" },
  ],
};

export default topic;
