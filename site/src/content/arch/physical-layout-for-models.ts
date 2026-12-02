import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "physical-layout-for-models",
  workflow: [
    { icon: "api", title: "List the queries and their filters" },
    { icon: "postgres", title: "Partition by month on the start time" },
    { icon: "postgres", title: "Load corrections through a key table" },
    { icon: "alert", title: "Alert when a query reads too many parts" },
  ],
  scale:
    "A small setup keeps one unpartitioned fact in PostgreSQL with an index on member and start time, and adds partitions when retention or size asks for them.",
  nodes: [
    { id: "web", icon: "web", name: "Rider web app", role: "start and end", job: "Sends the start and end of a ride to the ride API.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "service", job: "Writes the ride and its version.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the app's rides.", at: [0, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "extract", icon: "job", name: "Extract job", role: "scheduled", job: "Copies new and changed rides to the analytics database.", at: [1, 2], cards: ["aws--lambda-web-api"] },
    { id: "staging", icon: "postgres", name: "Staging table", role: "changed rides", job: "Rides waiting to be loaded.", at: [1, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "load", icon: "job", name: "Load job", role: "one transaction", job: "Reads staging and, in one transaction per batch, updates ride_key and fct_ride.", at: [2, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "fact", icon: "postgres", name: "ride_key and fct_ride", role: "monthly parts", job: "The key table and the partitioned ride fact in the analytics database.", at: [3, 1], cards: ["postgres--pg16-unique-includes-partition-key"] },
    { id: "maint", icon: "job", name: "Partition jobs", role: "create and drop", job: "Creates next month's empty partition ahead of the month, and detaches then drops partitions past retention.", at: [3, 0], cards: ["postgres--pg16-drop-partition-faster"] },
    { id: "check", icon: "job", name: "Check job", role: "and alerts", job: "Reads the query log and the partition list. Alerts on queries that read more partitions than their filter suggests, and on a missing next month.", at: [3, 2], cards: ["postgres--pg16-insert-needs-matching-partition"] },
    { id: "apis", icon: "api", name: "Report and trip APIs", role: "services", job: "Read fct_ride. The reporting API answers from the cache and fills it on a miss for an assumed 5 minutes. The trip-history API only reads.", at: [4, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Report cache", role: "5 minutes", job: "Holds station and revenue results.", at: [4, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "dash", icon: "web", name: "Reports web app", role: "ops, finance", job: "Shows the operations and finance reports.", at: [5, 1], cards: ["aws--lambda-web-api"] },
    { id: "support", icon: "web", name: "Support web app", role: "trip history", job: "Asks the trip-history API for one rider's rides. It writes nothing.", at: [4, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "web", to: "api", label: "send", kind: "data" },
    { from: "api", to: "appdb", label: "write", kind: "data" },
    { from: "appdb", to: "extract", label: "read", kind: "data" },
    { from: "extract", to: "staging", label: "write", kind: "data" },
    { from: "staging", to: "load", label: "read", kind: "data" },
    { from: "load", to: "fact", label: "write", kind: "data" },
    { from: "maint", to: "fact", label: "parts", kind: "schedule" },
    { from: "fact", to: "check", label: "read", kind: "control" },
    { from: "fact", to: "apis", label: "read", kind: "data" },
    { from: "apis", to: "cache", label: "fill", kind: "data" },
    { from: "apis", to: "dash", label: "show", kind: "data" },
    { from: "support", to: "apis", label: "ask", kind: "data" },
  ],
};

export default topic;
