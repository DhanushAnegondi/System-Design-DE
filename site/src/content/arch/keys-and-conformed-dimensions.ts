import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "keys-and-conformed-dimensions",
  spread: true,
  workflow: [
    { icon: "database", title: "Two systems name one customer differently" },
    { icon: "postgres", title: "A key map gives both one account ID" },
    { icon: "postgres", title: "Each version of the account gets a row key" },
    { icon: "postgres", title: "A fact picks the version for its event time" },
    { icon: "postgres", title: "Processes share the account dimension" },
  ],
  scale:
    "One choice for a small team: a Postgres it already runs holds the model, and two scheduled jobs load it. A warehouse that does not enforce keys needs its own checks for them.",
  nodes: [
    { id: "sources", icon: "database", name: "App and billing", role: "source systems", job: "Each keeps its own identifier for a customer. Billing also holds the invoices.", at: [0, 1], cards: ["azure--natural-key"] },
    { id: "identity", icon: "job", name: "Identity load", role: "scheduled job", job: "Reads source rows and the approved match table; writes the key map, review queue and account versions.", at: [1, 0], cards: ["azure--surrogate-consolidates-sources"] },
    { id: "keys", icon: "postgres", name: "Map and versions", role: "stored keys", job: "The key map and account versions in PostgreSQL. The map's primary key allows one row per source record.", at: [2, 0], cards: ["postgres--primary-key-identifier"] },
    { id: "facts", icon: "job", name: "Fact load", role: "job step 1", job: "The fact job's first step. Reads the map and account versions, then writes invoices, seat and plan changes, and one outcome per input. For an early account it also writes the map and an inferred version.", at: [1, 2], cards: ["azure--star-schema-time-based-key-lookup"] },
    { id: "ledger", icon: "postgres", name: "Fact tables", role: "events", job: "Invoices, seat changes and plan changes in PostgreSQL.", at: [3, 2], cards: ["postgres--primary-key-identifier"] },
    { id: "mrr", icon: "job", name: "Month-end build", role: "job step 2", job: "The fact job's second step. At month end, reads opening seats and plan, the seat and plan changes, the key map and account versions, and plan prices; writes one MRR row per app account.", at: [3, 1], cards: ["azure--fact-periodic-snapshot"] },
    { id: "published", icon: "postgres", name: "MRR months", role: "month-end facts", job: "Monthly recurring revenue (MRR) per account and month end, in PostgreSQL.", at: [4, 1], cards: ["azure--fact-periodic-snapshot"] },
    { id: "opening", icon: "database", name: "App accounts", role: "opening values", job: "The app's own table of accounts, with the seats and plan each one opened with.", at: [3, 0], cards: ["azure--natural-key"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "schedule", job: "Starts the identity load and the fact job, and the checks after each.", at: [1, 1], cards: ["airflow--data-interval"] },
    { id: "reportapi", icon: "api", name: "Reporting API", role: "service", job: "In our design, on a cache miss reads the MRR months, stores the result with an expiry and answers the web app.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "rcache", icon: "cache", name: "Report cache", role: "recent results", job: "Holds MRR results for repeat requests, for an assumed hour.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "finweb", icon: "web", name: "Finance web app", role: "dashboard", job: "Shows monthly recurring revenue per account.", at: [5, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "sources", to: "identity", label: "rows", kind: "data" },
    { from: "identity", to: "keys", label: "keys", kind: "data" },
    { from: "keys", to: "facts", label: "read", kind: "data" },
    { from: "sources", to: "facts", label: "events", kind: "data" },
    { from: "facts", to: "ledger", label: "facts", kind: "data" },
    { from: "ledger", to: "mrr", label: "changes", kind: "data" },
    { from: "keys", to: "mrr", label: "read", kind: "data" },
    { from: "opening", to: "mrr", label: "opening", kind: "data" },
    { from: "mrr", to: "published", label: "MRR", kind: "data" },
    { from: "airflow", to: "identity", label: "run", kind: "schedule" },
    { from: "airflow", to: "facts", label: "run", kind: "schedule" },
    { from: "published", to: "reportapi", label: "read", kind: "data" },
    { from: "reportapi", to: "rcache", label: "fill", kind: "data" },
    { from: "reportapi", to: "finweb", label: "reply", kind: "data" },
  ],
};

export default topic;
