// H5 production board. Our design from content/claims/h5.md; the flow is not run.
// The raw store is merged into the warehouse's raw tables, and the app's own writer is named in the database's job.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "ingestion-patterns",
  workflow: [
    { icon: "database", title: "Know each source" },
    { icon: "job", title: "Pull or receive" },
    { icon: "snowflake", title: "Land raw rows" },
    { icon: "alert", title: "Compare with source" },
  ],
  scale: "A small setup needs much less: one scheduled job that reads each source in full, while the sources are small enough to allow it.",
  endsOnNodes: true,
  // The tier order is the phone's reading order; this one lets every phone arrow run without crossing another.
  tiers: [
    { label: "Event stream", nodes: ["sensors", "kafka", "loader"] },
    { label: "Our app", nodes: ["jobs", "db", "cdc"] },
    { label: "Warehouse", nodes: ["dash", "wh"] },
    { label: "Payments", nodes: ["partner", "pull"] },
    { label: "Repairs", nodes: ["files", "pipe"] },
  ],
  nodes: [
    { id: "db", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds stations, rides and the outbox. The ride API behind the rider web app writes a ride and its outbox row in one transaction.", at: [0, 0], cards: ["aws--outbox-same-transaction"] },
    { id: "cdc", icon: "service", name: "Capture service", role: "managed service", job: "A managed service loads the ride table once, then follows its changes from the database log into raw tables.", at: [1, 0], cards: ["aws--dms-full-load-and-cdc-phases"] },
    { id: "jobs", icon: "function", name: "Copy and relay job", role: "two functions", job: "One function reads the whole station list and writes it to the warehouse. The other reads the outbox and sends ride events to Kafka.", at: [1, 1], cards: ["aws--outbox-duplicates-idempotent", "postgres--pg16-repeatable-read-one-snapshot"] },
    { id: "sensors", icon: "device", name: "Dock sensors", role: "readings", job: "Send dock readings to Kafka.", at: [0, 2], cards: ["kafka--delivery-semantics-definitions"] },
    { id: "kafka", icon: "kafka", name: "Kafka", role: "ride and dock events", job: "Keeps ride events and dock readings until retention removes them.", at: [1, 2], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "loader", icon: "function", name: "Stream load job", role: "function", job: "Reads from Kafka at its saved offset and writes raw rows into the warehouse.", at: [2, 2], cards: ["kafka--consumer-offset-position"] },
    { id: "partner", icon: "api", name: "Partner payments API", role: "pages of payments", job: "The payment partner's web service. It answers one page at a time and may refuse calls that come too fast.", at: [0, 3], cards: ["azure--throttling-429"] },
    { id: "pull", icon: "function", name: "Payment pull job", role: "function", job: "Asks the partner for pages of payments and writes them into the warehouse.", at: [1, 3], cards: ["azure--adf-rest-api-pagination"] },
    { id: "files", icon: "store", name: "Repair files", role: "nightly drop", job: "A file store where the repair shop's system puts one file each night.", at: [0, 4], cards: ["snowflake--snowpipe-continuous-file-drops"] },
    { id: "pipe", icon: "snowflake", name: "Snowpipe", role: "loads files", job: "A Snowflake pipe that loads each new file into a raw table.", at: [1, 4], cards: ["snowflake--pipe-load-metadata-14-days"] },
    { id: "wh", icon: "snowflake", name: "Snowflake", role: "raw tables", job: "Receives station, ride, event, payment and repair rows in raw tables.", at: [3, 2], cards: ["snowflake--bulk-copy-from-files"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "with a cache", job: "Reads ride and payment views from the warehouse and caches them for the dashboard.", at: [4, 2], cards: ["aws--elasticache-lazy-loading"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "db", to: "cdc", kind: "data" },
    { from: "db", to: "jobs", kind: "data" },
    { from: "jobs", to: "kafka", kind: "data" },
    { from: "sensors", to: "kafka", kind: "data" },
    { from: "kafka", to: "loader", kind: "data" },
    { from: "partner", to: "pull", kind: "data" },
    { from: "files", to: "pipe", kind: "data" },
    { from: "wh", to: "dash", kind: "data" },
    { from: "loader", to: "wh", kind: "data" },
    { from: "cdc", to: "wh", kind: "data" },
    { from: "jobs", to: "wh", kind: "data" },
    { from: "pull", to: "wh", kind: "data" },
    { from: "pipe", to: "wh", kind: "data" },
  ],
};

export default topic;
