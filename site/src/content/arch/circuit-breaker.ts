import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "circuit-breaker",
  spread: true,
  workflow: [
    { icon: "database", title: "Ask the breaker" },
    { icon: "lambda", title: "Call or refuse" },
    { icon: "postgres", title: "Store, move cursor" },
    { icon: "database", title: "Update the state" },
  ],
  scale:
    "In a small setup one scheduled job can keep the breaker state in the same database as its cursor.",
  nodes: [
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Receives each change of state from the pull job.", at: [1, 0], cards: ["azure--breaker-state-events"] },
    { id: "dlq", icon: "store", name: "Dead-letter store", role: "bad records", job: "Keeps a record the job cannot parse. It does not count against the breaker.", at: [3, 0], cards: ["azure--breaker-not-suitable-queues"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 5 min", job: "Keeps totals and their read-up-to time for an assumed 5 minutes.", at: [4, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "partner", icon: "api", name: "Payment partner API", role: "their service", job: "Answers the job's request with new payments, when it is up.", at: [1, 1], cards: ["azure--circuit-breaker-purpose"] },
    { id: "job", icon: "lambda", name: "Pull job", role: "a Lambda function", job: "Checks the breaker state first. When the pause ends it claims a trial with a conditional update. Then it calls or refuses, and records the result against its round.", at: [2, 1], cards: ["azure--open-fails-immediately", "aws--lambda-web-api"] },
    { id: "db", icon: "postgres", name: "App database", role: "payments, cursor", job: "In one transaction, stores payments keyed by payment ID and the new cursor.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "billing", icon: "api", name: "Billing API", role: "service", job: "Reads payments and the read-up-to time, plus the open state and when it opened. On a cache miss it fills the cache.", at: [4, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "finance", icon: "web", name: "Finance web app", role: "readers", job: "Shows totals, and 'partner unavailable since' while the breaker is open.", at: [5, 1], cards: ["aws--lambda-web-api"] },
    { id: "opsweb", icon: "web", name: "Operations web app", role: "a person", job: "Shows the current breaker state. A person can ask to close the breaker by hand.", at: [0, 2], cards: ["azure--breaker-manual-reset"] },
    { id: "opsapi", icon: "api", name: "Operations API", role: "service", job: "Reads state, failure count and open-until. On a person's request it closes the breaker and resets the failure count.", at: [1, 2], cards: ["azure--breaker-manual-reset"] },
    { id: "state", icon: "database", name: "Breaker state", role: "shared table", job: "Holds the state, round number, failure count, half-open success count, trial claims and their deadline, opened-at time and open-until time.", at: [2, 2], cards: ["aws--breaker-state-in-dynamodb", "aws--dynamodb-optimistic-locking"] },
  ],
  edges: [
    { from: "partner", to: "job", label: "reply", kind: "data" },
    { from: "job", to: "state", label: "write", kind: "control" },
    { from: "job", to: "db", label: "store", kind: "data" },
    { from: "job", to: "dlq", label: "bad", kind: "control" },
    { from: "job", to: "alert", label: "event", kind: "control" },
    { from: "db", to: "billing", label: "read", kind: "data" },
    { from: "state", to: "billing", label: "read", kind: "control" },
    { from: "billing", to: "cache", label: "fill", kind: "data" },
    { from: "billing", to: "finance", label: "show", kind: "data" },
    { from: "state", to: "opsapi", label: "read", kind: "control" },
    { from: "opsapi", to: "state", label: "reset", kind: "control" },
    { from: "opsapi", to: "opsweb", label: "show", kind: "data" },
    { from: "opsweb", to: "opsapi", label: "close", kind: "control" },
  ],
};

export default topic;
