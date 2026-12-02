import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "readiness-markers-and-triggers",
  workflow: [
    { icon: "s3", title: "Files, then marker" },
    { icon: "lambda", title: "A message arrives" },
    { icon: "airflow", title: "Start the run" },
    { icon: "postgres", title: "Check and bill" },
  ],
  scale:
    "A small setup can have one scheduled task wait for the marker, with a sensor in reschedule mode, and then run the job.",
  nodes: [
    { id: "export", icon: "job", name: "Partner export job", role: "producer", job: "Writes the data files first and the marker last.", at: [0, 0], cards: ["aws--s3-single-key-atomic"] },
    { id: "s3", icon: "s3", name: "Object storage", role: "Amazon S3", job: "Holds the files and announces the marker object.", at: [1, 0], cards: ["aws--s3-events-at-least-once"] },
    { id: "trigger", icon: "lambda", name: "Trigger function", role: "Lambda", job: "Receives the object name and tells the workflow API about this batch.", at: [2, 0], cards: ["aws--s3-events-at-least-once"] },
    { id: "workflow", icon: "airflow", name: "Workflow API", role: "Airflow REST", job: "Takes an asset event, and the scheduler then starts the billing run.", at: [3, 0], cards: ["airflow--external-asset-events-rest"] },
    { id: "cache", icon: "cache", name: "Totals cache", role: "assumed 5 min", job: "Keeps totals for an assumed 5 minutes.", at: [5, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "job", icon: "job", name: "Billing job", role: "checks, bills", job: "Reads each file once, checks counts and SHA-256 of those bytes, and replaces the batch's charges from the same bytes.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "db", icon: "postgres", name: "Billing database", role: "charges, ledger", job: "Takes the charges and the batch's marker hash and state in one transaction, as we propose.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "api", icon: "api", name: "Billing API", role: "service", job: "Reads charges and the batch behind them, and fills the cache on a miss.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Raises a notice for a missed deadline or a held batch.", at: [3, 2], cards: ["airflow--sensor-succeeds-or-times-out"] },
    { id: "deadline", icon: "job", name: "Deadline check", role: "scheduled", job: "Reads finished and held batches and looks for a batch that is late.", at: [4, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "web", icon: "web", name: "Operations web app", role: "readers", job: "Shows totals, or that tonight's batch is still awaited.", at: [5, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "export", to: "s3", label: "files", kind: "data" },
    { from: "s3", to: "trigger", label: "event", kind: "data" },
    { from: "trigger", to: "workflow", label: "asset", kind: "control" },
    { from: "workflow", to: "job", label: "start", kind: "control" },
    { from: "s3", to: "job", label: "read", kind: "data" },
    { from: "job", to: "db", label: "commit", kind: "data" },
    { from: "db", to: "api", label: "read", kind: "data" },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "web", label: "show", kind: "data" },
    { from: "db", to: "deadline", label: "read", kind: "control" },
    { from: "deadline", to: "alert", label: "alert", kind: "control" },
  ],
};

export default topic;
