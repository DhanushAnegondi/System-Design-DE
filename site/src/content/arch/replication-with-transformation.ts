import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "replication-with-transformation",
  workflow: [
    { icon: "secret", title: "Fetch the key" },
    { icon: "postgres", title: "Mask in the query" },
    { icon: "postgres", title: "Replace the copy" },
    { icon: "web", title: "Report on it" },
  ],
  scale:
    "A small setup can have the copy job write a separate schema and give analysts a role limited to it.",
  nodes: [
    { id: "web", icon: "web", name: "Rider web app", role: "riders", job: "Sends profile and support ticket forms.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Account API", role: "service", job: "Writes riders and tickets.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "db", icon: "postgres", name: "App database", role: "source", job: "Holds the real riders and tickets, and computes the masked rows when the copy job asks.", at: [2, 0], cards: ["postgres--pg16-repeatable-read-one-snapshot"] },
    { id: "cache", icon: "cache", name: "Report cache", role: "assumed 15 min", job: "Keeps counts by zone and ticket topic for an assumed 15 minutes.", at: [4, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "secret", icon: "secret", name: "Secret store", role: "token key", job: "Holds the key the copy job reads before each run.", at: [1, 1], cards: ["postgres--pg16-hmac-needs-key"] },
    { id: "job", icon: "lambda", name: "Copy job", role: "scheduled Lambda", job: "Sends the key with its query over an encrypted connection, reads masked rows and replaces both copy tables in one transaction.", at: [2, 1], cards: ["postgres--pg16-pgcrypto-clear-text"] },
    { id: "analytics", icon: "postgres", name: "Analytics database", role: "masked copy", job: "Holds riders_masked and tickets_masked.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "report", icon: "api", name: "Reporting API", role: "service", job: "On a cache miss reads counts from the copy and fills the cache.", at: [4, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "analyst", icon: "web", name: "Analyst web app", role: "readers", job: "Shows the reports.", at: [5, 1], cards: ["aws--lambda-web-api"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Raises a notice for a failed run or a source column with no rule.", at: [2, 2], cards: ["postgres--pg16-transaction-atomic"] },
  ],
  edges: [
    { from: "web", to: "api", label: "forms", kind: "data" },
    { from: "api", to: "db", label: "write", kind: "data" },
    { from: "secret", to: "job", label: "key", kind: "control" },
    { from: "db", to: "job", label: "masked", kind: "data" },
    { from: "job", to: "analytics", label: "replace", kind: "data" },
    { from: "analytics", to: "report", label: "read", kind: "data" },
    { from: "report", to: "cache", label: "fill", kind: "data" },
    { from: "report", to: "analyst", label: "show", kind: "data" },
    { from: "job", to: "alert", label: "alert", kind: "control" },
  ],
};

export default topic;
