import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "fan-out",
  workflow: [
    { icon: "job", title: "List zones" },
    { icon: "job", title: "One worker each" },
    { icon: "store", title: "Load or set aside" },
    { icon: "postgres", title: "Join and publish" },
  ],
  scale: "A small setup can let one job read every file and handle bad rows itself, with no split in the scheduler.",
  spread: true,
  nodes: [
    { id: "export", icon: "job", name: "Export jobs", role: "one per zone", job: "Write one file per zone and ride day. Sending a file again gives it the next version.", at: [0, 0], cards: ["airflow--mapping-at-runtime"] },
    { id: "files", icon: "store", name: "Zone files", role: "by day, version", job: "Keeps each file. A new version never overwrites an old one.", at: [0, 1], cards: ["airflow--xcom-small-only"] },
    { id: "workers", icon: "airflow", name: "Worker task", role: "one per zone", job: "Each reads one file. A failing one is copied to quarantine. Then its line in the slot table changes in one transaction.", at: [1, 1], cards: ["airflow--max-active-tis-per-dag"] },
    { id: "slots", icon: "postgres", name: "Slot table", role: "manifest and rows", job: "One line per expected zone and ride day: waiting, loaded or quarantined, with its rows, file version and attempt number.", at: [2, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "join", icon: "airflow", name: "Join task", role: "one publish", job: "Waits until every expected zone has an outcome, then replaces the ride day and its counts in one transaction.", at: [2, 0], cards: ["airflow--join-after-branch-rule"] },
    { id: "facts", icon: "postgres", name: "Facts table", role: "Postgres", job: "The published rides of a day, each zone's file version and outcome, the quarantine list, and how many zones were loaded and quarantined.", at: [3, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "registry", icon: "postgres", name: "Registry table", role: "active zones", job: "Says which zones exist, and from which date.", at: [2, 2], cards: ["airflow--mapping-at-runtime"] },
    { id: "list", icon: "airflow", name: "List task", role: "Airflow task", job: "Reads the registry, adds a waiting line for each active zone that has none, and fails if the list is short.", at: [1, 2], cards: ["airflow--zero-length-map-skipped"] },
    { id: "quarantine", icon: "store", name: "Quarantine files", role: "failed files", job: "A copy of each file that failed its check, for a person to look at.", at: [1, 0], cards: ["aws--sfn-choice-no-default-error"] },
    { id: "api", icon: "api", name: "Report API", role: "service", job: "Reads a day's totals and missing zones. On a cache miss it fills the cache.", at: [4, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "monitor", icon: "job", name: "Monitor job", role: "looks for gaps", job: "Checks the registry against the slot table for missing lines or outcomes, and that the day is published. It compares each published zone version and outcome with the latest ready version in the slot table, and flags a difference older than an assumed 10 minutes.", at: [3, 2], cards: ["aws--cloudwatch-missing-data-default"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Tells a person which zones are missing or quarantined, or that the day is not published or is behind the slot table.", at: [4, 2], cards: ["aws--cloudwatch-missing-data-default"] },
    { id: "cache", icon: "cache", name: "Cache", role: "15 minutes", job: "Keeps totals and the quarantine list together for an assumed 15 minutes, so a repair can take that long to show.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "webapp", icon: "web", name: "Operations web app", role: "readers", job: "Shows the ride totals and the quarantine list.", at: [5, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "export", to: "files", label: "write", kind: "data" },
    { from: "files", to: "workers", label: "read", kind: "data", sCurve: true },
    { from: "registry", to: "list", label: "read", kind: "data" },
    { from: "list", to: "slots", label: "expect", kind: "data", sCurve: true },
    { from: "workers", to: "slots", label: "save", kind: "data" },
    { from: "slots", to: "join", label: "read", kind: "data" },
    { from: "slots", to: "monitor", label: "read", kind: "data", sCurve: true },
    { from: "workers", to: "quarantine", label: "copy", kind: "data" },
    { from: "join", to: "facts", label: "swap", kind: "data" },
    { from: "facts", to: "api", label: "read", kind: "data", sCurve: true },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "webapp", label: "show", kind: "data", sCurve: true },
    { from: "facts", to: "monitor", label: "check", kind: "control", sCurve: true },
    { from: "registry", to: "monitor", label: "expect", kind: "control" },
    { from: "monitor", to: "alert", label: "alert", kind: "control" },
  ],
};

export default topic;
