import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "envelopes-and-metadata-columns",
  workflow: [
    { icon: "api", title: "Save the payment and its release" },
    { icon: "kafka", title: "Send the context as headers" },
    { icon: "postgres", title: "Copy the context into columns" },
    { icon: "alert", title: "Alert on missing context" },
  ],
  scale:
    "A small setup: one service writes the payment and its context columns straight into one database. No topic and no headers until a second system needs the events.",
  spread: true,
  nodes: [
    { id: "rider", icon: "web", name: "Rider web app", role: "riders", job: "Sends the payment for a ride.", at: [2, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Payment API", role: "service", job: "In one transaction writes the payment row and an outbox row with the event ID and the release that wrote it.", at: [3, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "payments, outbox", job: "PostgreSQL. The outbox lists the events still to send.", at: [4, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "publisher", icon: "lambda", name: "Outbox publisher", role: "a Lambda function", job: "Puts the payment in the value and the context in headers, then marks the outbox row sent. A crash between the two sends it again.", at: [5, 0], cards: ["kafka--record-header-key-and-bytes"] },
    { id: "topic", icon: "kafka", name: "Payments topic", role: "value and headers", job: "The payments topic. Each record has the payment as its value and the context beside it.", at: [5, 1], cards: ["kafka--record-header-key-and-bytes"] },
    { id: "loader", icon: "job", name: "Loader job", role: "our consumer", job: "Reads records and headers. In one transaction writes the payment, its metadata columns and the outcome, then commits the offset.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "dlq", icon: "kafka", name: "Dead-letter topic", role: "kept for a person", job: "Takes a record the loader cannot parse, with its headers, so no personal data or secrets go in headers.", at: [3, 2], cards: ["kafka--connect-dlq-context-headers"] },
    { id: "ledger", icon: "postgres", name: "Ledger database", role: "payment, outcome", job: "PostgreSQL. The payment table has context columns; the outcome table has one row per record read.", at: [1, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "sink", icon: "kafka", name: "Snowflake sink", role: "classic connector", job: "The classic Snowflake Kafka connector reads the same records.", at: [5, 2], cards: ["snowflake--kafka-record-metadata-fields"] },
    { id: "sftable", icon: "snowflake", name: "Snowflake table", role: "RECORD_METADATA", job: "Holds the record's content, and its topic, partition, offset and headers in RECORD_METADATA.", at: [4, 2], cards: ["snowflake--kafka-record-metadata-fields"] },
    { id: "finapi", icon: "api", name: "Finance API", role: "service", job: "Answers totals with the release and how far the data is read. On a cache miss it reads the ledger database.", at: [0, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 5 min", job: "Keeps totals and their 'read up to' for an assumed 5 minutes.", at: [0, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "finweb", icon: "web", name: "Finance web app", role: "finance team", job: "Shows the totals and which release wrote each payment.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "check", icon: "job", name: "Check job", role: "job", job: "Reads the number of held records and the share of rows with an empty producer.", at: [1, 2], cards: ["aws--lambda-web-api"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Hears about breaches of those two checks.", at: [2, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "rider", to: "api", label: "pay", kind: "data", sCurve: true },
    { from: "api", to: "appdb", label: "commit", kind: "data", sCurve: true },
    { from: "appdb", to: "publisher", label: "read", kind: "data" },
    { from: "publisher", to: "appdb", label: "mark", kind: "control", sCurve: true },
    { from: "publisher", to: "topic", label: "send", kind: "data", sCurve: true },
    { from: "topic", to: "loader", label: "read", kind: "data" },
    { from: "loader", to: "ledger", label: "write", kind: "data" },
    { from: "loader", to: "dlq", label: "reject", kind: "data", sCurve: true },
    { from: "topic", to: "sink", label: "read", kind: "data", sCurve: true },
    { from: "sink", to: "sftable", label: "write", kind: "data" },
    { from: "ledger", to: "finapi", label: "read", kind: "data" },
    { from: "finapi", to: "cache", label: "fill", kind: "data" },
    { from: "finapi", to: "finweb", label: "show", kind: "data" },
    { from: "ledger", to: "check", label: "read", kind: "data", sCurve: true },
    { from: "check", to: "alert", label: "breach", kind: "control", sCurve: true },
  ],
};

export default topic;
