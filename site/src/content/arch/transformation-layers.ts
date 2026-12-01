// B4 production board. Our design from content/claims/b4.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "transformation-layers",
  workflow: [
    { icon: "alert", title: "Validate" },
    { icon: "job", title: "Clean" },
    { icon: "database", title: "Join" },
    { icon: "store", title: "Aggregate" },
  ],
  scale: "A small team needs much less: one database holds the raw and report tables, and a scheduled script is the job.",
  endsOnNodes: true,
  tiers: [
    { label: "Ride app", nodes: ["app", "api", "db"] },
    { label: "Loading", nodes: ["extract", "raw"] },
    { label: "Daily run", nodes: ["sched", "job", "alert"] },
    { label: "Reports", nodes: ["report", "rapi", "fin"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Ride web app", role: "riders", job: "Riders finish rides here.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "one writer", job: "Saves each finished ride in the app database.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "db", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the app's own rides.", at: [0, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "extract", icon: "job", name: "Extract job", role: "nightly copy", job: "Reads one day of rides, writes them as text, and says when the copy is complete.", at: [1, 2], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "raw", icon: "postgres", name: "Raw tables", role: "warehouse", job: "The day's rides as sent, and the station list.", at: [2, 2], cards: ["postgres--pg16-input-is-valid"] },
    { id: "sched", icon: "job", name: "Scheduler service", role: "once a day", job: "Starts the extract, then starts the transform once that day's copy is complete.", at: [3, 0], cards: ["airflow--platform-schedules-workflows"] },
    { id: "job", icon: "job", name: "Transform job", role: "four steps", job: "Validates, cleans, joins and adds up, then publishes in one transaction.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Receives a failed check or the reject count from the job.", at: [3, 2], cards: ["aws--cloudwatch-missing-data-default"] },
    { id: "report", icon: "postgres", name: "Report tables", role: "warehouse", job: "Totals, rejected rows and held rows for each day.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "rapi", icon: "api", name: "Reporting API", role: "reads totals", job: "Returns the totals and the day they cover.", at: [5, 1], cards: ["aws--lambda-web-api"] },
    { id: "fin", icon: "web", name: "Finance web app", role: "readers", job: "Finance sees rides and revenue per station.", at: [6, 1], cards: ["aws--lambda-web-api"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "api", kind: "data" },
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "extract", kind: "data" },
    { from: "extract", to: "raw", kind: "data" },
    { from: "sched", to: "extract", label: "first", kind: "schedule" },
    { from: "sched", to: "job", label: "then", kind: "schedule" },
    { from: "raw", to: "job", kind: "data" },
    { from: "job", to: "report", kind: "data" },
    { from: "report", to: "rapi", kind: "data" },
    { from: "rapi", to: "fin", kind: "data" },
    { from: "job", to: "alert", kind: "control" },
  ],
};

export default topic;
