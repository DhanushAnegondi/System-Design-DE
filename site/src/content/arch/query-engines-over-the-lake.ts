// E3 production board. Our design from content/claims/e3.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "query-engines-over-the-lake",
  workflow: [
    { icon: "spark", title: "Spark writes the rides table" },
    { icon: "glue", title: "The catalog names its state" },
    { icon: "snowflake", title: "A warehouse answers the dashboard" },
    { icon: "athena", title: "A workgroup runs the long scan" },
    { icon: "alert", title: "Queued and refused queries alert" },
  ],
  scale: "A small team with one person running one job at a time can query on one machine and needs no second pool, workgroup or warehouse.",
  endsOnNodes: true,
  tiers: [
    { label: "Dashboard", nodes: ["warehouse", "dash"] },
    { label: "Storage", nodes: ["s3"] },
    { label: "Writer", nodes: ["spark"] },
    { label: "Catalog", nodes: ["catalog"] },
    { label: "Long scan", nodes: ["person", "athena"] },
    { label: "Watch", nodes: ["alert"] },
  ],
  nodes: [
    { id: "dash", icon: "web", name: "Dashboard app", role: "short queries", job: "Asks many short questions each morning. Keeps each answer with the time it was read and shows that one when a query gets none.", at: [1, 0], cards: ["snowflake--warehouse-queues-when-full"] },
    { id: "warehouse", icon: "snowflake", name: "Snowflake warehouse", role: "query engine", job: "Its own compute for the dashboard. Reads the catalog, then the files, as of its last refresh.", at: [2, 0], cards: ["snowflake--warehouse-independent-compute"] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "keeps the bytes", job: "Holds the table's data and metadata files. Every engine reads from the same place.", at: [2, 1], cards: ["aws--s3-request-rate-per-prefix"] },
    { id: "spark", icon: "spark", name: "Spark job", role: "only writer", job: "The nightly job. Writes data and metadata files, then commits through the catalog.", at: [2, 2], cards: ["iceberg--commit-swaps-metadata-pointer"] },
    { id: "catalog", icon: "glue", name: "Glue catalog", role: "current table", job: "Names the current metadata of the rides table. Engines read it before they read files.", at: [2, 3], cards: ["iceberg--catalog-tracks-current-metadata"] },
    { id: "person", icon: "person", name: "Data scientist", role: "one long scan", job: "Runs one long scan over two years of rides.", at: [0, 2], cards: ["aws--athena-workgroups-separate"] },
    { id: "athena", icon: "athena", name: "Amazon Athena", role: "its own workgroup", job: "Runs the long scan in its own workgroup. Reads the current snapshot, then the files.", at: [1, 2], cards: ["aws--athena-reads-writes-iceberg"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "queued, refused", job: "Takes each engine's queued time and refused queries and tells a person.", at: [1, 1], cards: ["aws--athena-data-usage-workgroup-alarm"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "spark", to: "s3", kind: "data" },
    { from: "spark", to: "catalog", kind: "control", label: "commit" },
    { from: "catalog", to: "warehouse", kind: "control" },
    { from: "s3", to: "warehouse", kind: "data" },
    { from: "catalog", to: "athena", kind: "control" },
    { from: "s3", to: "athena", kind: "data" },
    { from: "dash", to: "warehouse", kind: "control" },
    { from: "person", to: "athena", kind: "control" },
    { from: "warehouse", to: "alert", kind: "control" },
    { from: "athena", to: "alert", kind: "control" },
  ],
};

export default topic;
