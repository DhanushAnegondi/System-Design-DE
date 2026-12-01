// B6 production board. Our design from content/claims/b6.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "airflow-dag-run",
  workflow: [
    { icon: "airflow", title: "Create the run" },
    { icon: "job", title: "Run steps in order" },
    { icon: "database", title: "Replace one day" },
    { icon: "alert", title: "Alert on failure" },
  ],
  scale: "A small team can start with one scheduled script and a last-day-done table, and add Airflow when steps, retries and past days need it.",
  endsOnNodes: true,
  tiers: [
    { label: "Rides", nodes: ["api", "db"] },
    { label: "Airflow", nodes: ["alert", "airflow"] },
    { label: "Tasks", nodes: ["report", "write", "extract"] },
    { label: "Data", nodes: ["wh", "raw"] },
    { label: "Finance", nodes: ["email", "repapi", "finweb"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "writes rides", job: "Writes each finished ride to the app database.", at: [0, 2], cards: ["airflow--platform-schedules-workflows"] },
    { id: "db", icon: "database", name: "App database", role: "live rides", job: "Holds the rides the app writes. The extract task reads one named day from it.", at: [1, 2], cards: ["airflow--never-read-latest"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "scheduler", job: "Creates one run a day and queues each task for a worker once the tasks before it succeeded.", at: [3, 0], cards: ["airflow--default-waits-for-all-upstream", "airflow--task-scheduled-queued"] },
    { id: "alert", icon: "alert", name: "On-call alerting", role: "to on call", job: "Failure callbacks tell on call when a worker's execution fails a task or run. UI and CLI changes run none, so watch states too.", at: [4, 0], cards: ["airflow--callbacks-worker-only"] },
    { id: "extract", icon: "job", name: "Extract task", role: "one ride day", job: "Writes the day's input as a new file, named by day and version, never rewritten. A retry hands on the finished file.", at: [2, 1], cards: ["airflow--task-idempotent-rerun"] },
    { id: "write", icon: "job", name: "Load and totals job", role: "two tasks", job: "Load replaces the day's rides and stamps the input version. Totals then checks that version and replaces the totals.", at: [3, 1], cards: ["airflow--task-idempotent-rerun"] },
    { id: "report", icon: "job", name: "Report task", role: "sends it", job: "Reads totals and stamp together, sends with the ride day only if the version is its own. After a crash it may send twice.", at: [4, 1], cards: ["airflow--task-idempotent-rerun"] },
    { id: "raw", icon: "store", name: "Raw files", role: "by day, version", job: "Keeps each input file under its ride day and input version.", at: [2, 2], cards: ["airflow--never-read-latest"] },
    { id: "wh", icon: "database", name: "Warehouse", role: "rides, totals", job: "Holds each day's rides and totals, both stamped with an input version.", at: [3, 2], cards: ["airflow--task-idempotent-rerun"] },
    { id: "email", icon: "service", name: "Email service", role: "delivers", job: "Delivers the report to finance.", at: [5, 1], cards: ["airflow--platform-schedules-workflows"] },
    { id: "repapi", icon: "api", name: "Reporting API", role: "read only", job: "Reads the totals from the warehouse.", at: [5, 2], cards: ["airflow--platform-schedules-workflows"] },
    { id: "finweb", icon: "web", name: "Finance web app", role: "for the team", job: "Shows the totals with their ride day.", at: [6, 2], cards: ["airflow--platform-schedules-workflows"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "extract", kind: "data" },
    { from: "extract", to: "raw", kind: "data" },
    { from: "raw", to: "write", kind: "data" },
    { from: "write", to: "wh", kind: "data" },
    { from: "wh", to: "report", kind: "data" },
    { from: "report", to: "email", kind: "data" },
    { from: "wh", to: "repapi", kind: "data" },
    { from: "repapi", to: "finweb", kind: "data" },
    { from: "airflow", to: "extract", kind: "schedule" },
    { from: "airflow", to: "write", kind: "schedule" },
    { from: "airflow", to: "report", kind: "schedule" },
    { from: "airflow", to: "alert", kind: "control" },
  ],
};

export default topic;
