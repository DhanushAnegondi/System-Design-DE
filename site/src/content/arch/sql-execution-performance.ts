// H4 production board. Our design from content/claims/h4.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "sql-execution-performance",
  workflow: [
    { icon: "api", title: "Save a ride" },
    { icon: "job", title: "Copy the day" },
    { icon: "job", title: "Analyze it" },
    { icon: "alert", title: "Watch slow plans" },
  ],
  scale: "A small team needs much less: one database, ANALYZE at the end of the load and the slow statement log.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "rideapi", "appdb"] },
    { label: "Load", nodes: ["loadjob"] },
    { label: "Reporting", nodes: ["reportdb"] },
    { label: "Readers", nodes: ["reportapi", "cache", "ops"] },
    { label: "Watch", nodes: ["alert", "logs"] },
  ],
  nodes: [
    { id: "rider", icon: "web", name: "Rider web app", role: "ride start, end", job: "Calls the ride API when a ride starts and ends.", at: [0, 0], cards: ["postgres--pg16-plan-is-a-tree"] },
    { id: "rideapi", icon: "api", name: "Ride API", role: "writes rides", job: "Writes rides and payments to the app database.", at: [1, 0], cards: ["postgres--pg16-plan-is-a-tree"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the live rides and payments.", at: [2, 0], cards: ["postgres--pg16-plan-is-a-tree"] },
    { id: "loadjob", icon: "job", name: "Load job", role: "copies, analyzes", job: "Reads the day from the app database, writes it to the reporting database, then runs ANALYZE there.", at: [3, 0], cards: ["postgres--pg16-analyze-random-sample"] },
    { id: "reportdb", icon: "postgres", name: "Reporting database", role: "PostgreSQL", job: "Holds rides and payments for reports. With auto_explain loaded and log limits set, it logs slow statements, plans and temporary files.", at: [4, 0], cards: ["postgres--pg16-auto-explain-load", "postgres--pg16-log-min-duration", "postgres--pg16-auto-explain-min-duration", "postgres--pg16-log-temp-files"] },
    { id: "reportapi", icon: "api", name: "Report API", role: "runs the report", job: "Answers the operations app. It reads rows from the cache; on a miss it runs the report query and stores them.", at: [5, 0], cards: ["postgres--pg16-cheapest-estimated-plan"] },
    { id: "cache", icon: "cache", name: "Report cache", role: "report rows", job: "Keeps report rows the report API stored, and returns them to it.", at: [5, 1], cards: ["postgres--pg16-cheapest-estimated-plan"] },
    { id: "ops", icon: "web", name: "Operations web app", role: "asks for reports", job: "Calls the report API.", at: [6, 0], cards: ["postgres--pg16-cheapest-estimated-plan"] },
    { id: "logs", icon: "store", name: "Log files", role: "slow, spilled", job: "Holds the slow statements, their plans and the temporary file entries.", at: [4, 1], cards: ["postgres--pg16-log-temp-files"] },
    { id: "alert", icon: "alert", name: "Alert job", role: "reads the log", job: "Reads the log and alerts on slow or spilling queries.", at: [3, 1], cards: ["postgres--pg16-log-min-duration"] },
  ],
  edges: [
    { from: "rider", to: "rideapi", kind: "data" },
    { from: "rideapi", to: "appdb", kind: "data" },
    { from: "appdb", to: "loadjob", kind: "data" },
    { from: "loadjob", to: "reportdb", kind: "data" },
    { from: "reportdb", to: "reportapi", kind: "data" },
    { from: "ops", to: "reportapi", kind: "control" },
    { from: "reportapi", to: "cache", kind: "data" },
    { from: "cache", to: "reportapi", kind: "data" },
    { from: "reportdb", to: "logs", kind: "control" },
    { from: "logs", to: "alert", kind: "control" },
  ],
};

export default topic;
