import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "late-data-into-closed-partitions",
  spread: true,
  workflow: [
    { icon: "device", title: "A sensor reconnects and resends" },
    { icon: "iceberg", title: "Append the unseen readings to raw" },
    { icon: "iceberg", title: "Recompute and replace the days" },
    { icon: "web", title: "Tell readers the day was restated" },
  ],
  scale:
    "A smaller setup: a Lambda function writes files to S3, a scheduled job loads Snowflake, a task on an append-only stream replaces the affected days, and a cache sits in front of the API. The jobs that react to a restated day are on the After a restatement board.",
  nodes: [
    { id: "sensors", icon: "device", name: "Fridge sensors", role: "devices", job: "Send readings, and send them again after a lost connection.", at: [3, 0], cards: ["aws--lambda-web-api"] },
    { id: "ingest", icon: "api", name: "Ingest API", role: "API Gateway, Lambda", job: "Receives readings and writes one message per reading to the queue.", at: [4, 0], cards: ["aws--lambda-web-api"] },
    { id: "queue", icon: "queue", name: "Queue", role: "messages", job: "Holds the readings until the landing job takes them.", at: [5, 0], cards: ["aws--lambda-sqs-at-least-once"] },
    { id: "landing", icon: "job", name: "Landing job", role: "job", job: "Takes messages from the queue and writes files, each batch with a batch id.", at: [5, 1], cards: ["aws--lambda-sqs-at-least-once"] },
    { id: "files", icon: "s3", name: "Landing files", role: "batches", job: "The batch files, kept as they arrived.", at: [5, 2], cards: ["iceberg--orphan-files-causes"] },
    { id: "rawload", icon: "job", name: "Raw load job", role: "job", job: "Skips stored reading ids, appends the unseen readings and commits through the Iceberg catalog.", at: [4, 2], cards: ["pyiceberg--append"] },
    { id: "raw", icon: "iceberg", name: "readings_raw", role: "every reading", job: "One row per reading, partitioned by event day, with the batch it arrived in.", at: [3, 2], cards: ["pyiceberg--append"] },
    { id: "summary", icon: "job", name: "Summary job", role: "job", job: "Recomputes the batch's days from raw. Waits for earlier pending rows of those days, writes a pending row to restated_days, tags its commit with batch and days, checks that commit, then releases the row (proposed).", at: [2, 2], cards: ["pyiceberg--dynamic-partition-overwrite", "iceberg--snapshot-summary-map"] },
    { id: "daily", icon: "iceberg", name: "fridge_daily", role: "published days", job: "One row per day: number of readings and highest temperature.", at: [2, 0], cards: ["pyiceberg--dynamic-partition-overwrite"] },
    { id: "restated", icon: "database", name: "restated_days", role: "durable record", job: "One row per batch and day with the old and new values, pending until the new snapshot is published.", at: [1, 2], cards: ["iceberg--commit-atomic-replace"] },
    { id: "catalog", icon: "iceberg", name: "Iceberg catalog", role: "table pointers", job: "Each table's commit becomes visible when the catalog points at it. The two tables commit one at a time.", at: [4, 1], cards: ["iceberg--commit-atomic-replace"] },
    { id: "api", icon: "api", name: "Reporting API", role: "service", job: "Answers from the cache; on a miss reads the totals from fridge_daily and the released restatement mark from restated_days, and caches both.", at: [1, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Day cache", role: "day totals", job: "Day totals and restatement marks for repeat reads. The cache refresh job deletes restated days from it. Each entry has a short expiry, because a read that overlaps the refresh can put an old total back.", at: [0, 1], cards: ["aws--elasticache-lazy-loading", "aws--elasticache-ttl-expires-key"] },
    { id: "web", icon: "web", name: "Manager web app", role: "store manager", job: "Shows the totals, with a restated mark where a day changed.", at: [1, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "sensors", to: "ingest", label: "send", kind: "data" },
    { from: "ingest", to: "queue", label: "put", kind: "data" },
    { from: "queue", to: "landing", label: "take", kind: "data" },
    { from: "landing", to: "files", label: "write", kind: "data" },
    { from: "files", to: "rawload", label: "read", kind: "data" },
    { from: "rawload", to: "raw", label: "append", kind: "data" },
    { from: "raw", to: "summary", label: "read", kind: "data" },
    { from: "summary", to: "daily", label: "swap", kind: "data" },
    { from: "daily", to: "api", label: "read", kind: "data" },
    { from: "summary", to: "restated", label: "record", kind: "data" },
    { from: "restated", to: "api", label: "marks", kind: "data" },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "web", label: "totals", kind: "data" },
    { from: "rawload", to: "catalog", label: "commit", kind: "control" },
    { from: "summary", to: "catalog", label: "commit", kind: "control" },
  ],
};

/** The page's companion board, "After a restatement": every reader of restated_days and its writer. Only this page
 * shows it, so it is not in the `arch` index. */
export const restated: TopicArch = {
  slug: "late-data-restated",
  spread: true,
  workflow: [],
  scale:
    "The summary job keeps the old value in a pending row before it publishes, and tags its commit with batch and days. A retry looks for that tag to learn whether its commit landed, then releases the values it first recorded. A later batch for the same day waits until then.",
  nodes: [
    { id: "summary", icon: "job", name: "Summary job", role: "writer", job: "Waits for earlier pending rows of the same day, writes a pending row keyed by batch and day with old and new values, tags its commit with batch and days, checks that commit, then releases the row.", at: [3, 2], cards: ["iceberg--commit-atomic-replace", "iceberg--snapshot-summary-map"] },
    { id: "restated", icon: "database", name: "restated_days", role: "durable record", job: "One row per batch and day. Readers take released rows only.", at: [2, 2], cards: ["iceberg--commit-atomic-replace"] },
    { id: "daily", icon: "iceberg", name: "fridge_daily", role: "published days", job: "The published day totals.", at: [4, 2], cards: ["pyiceberg--dynamic-partition-overwrite"] },
    { id: "rollup", icon: "job", name: "Rollup job", role: "job", job: "Takes the affected months from restated_days, reads all daily rows of each and writes the monthly table.", at: [5, 1], cards: ["iceberg--commit-atomic-replace"] },
    { id: "monthly", icon: "iceberg", name: "Monthly table", role: "month totals", job: "Month totals, written again for each affected month.", at: [5, 2], cards: ["iceberg--commit-atomic-replace"] },
    { id: "refresh", icon: "job", name: "Cache refresh job", role: "job", job: "Reads restated_days and deletes those days from the day cache.", at: [1, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Day cache", role: "totals and marks", job: "Cached day totals with their restatement mark, each with a short expiry.", at: [1, 0], cards: ["aws--elasticache-lazy-loading", "aws--elasticache-ttl-expires-key"] },
    { id: "monitor", icon: "job", name: "Monitoring job", role: "job", job: "Reads restated_days and sends a notice when a new value crosses the temperature limit and the old one did not.", at: [1, 2], cards: ["aws--lambda-web-api"] },
    { id: "person", icon: "person", name: "Store manager", role: "notified", job: "Gets the threshold notice.", at: [0, 2], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Reporting API", role: "service", job: "Reads published totals and the matching restatement mark, and caches both.", at: [3, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "web", icon: "web", name: "Manager web app", role: "dashboard", job: "Shows the totals with the restated mark.", at: [5, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "summary", to: "restated", label: "record", kind: "data" },
    { from: "summary", to: "daily", label: "swap", kind: "data" },
    { from: "restated", to: "rollup", label: "read", kind: "data" },
    { from: "daily", to: "rollup", label: "read", kind: "data" },
    { from: "rollup", to: "monthly", label: "write", kind: "data" },
    { from: "restated", to: "refresh", label: "read", kind: "data" },
    { from: "refresh", to: "cache", label: "delete", kind: "control" },
    { from: "restated", to: "monitor", label: "read", kind: "data" },
    { from: "monitor", to: "person", label: "notice", kind: "data" },
    { from: "restated", to: "api", label: "read", kind: "data" },
    { from: "daily", to: "api", label: "read", kind: "data" },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "web", label: "totals", kind: "data" },
  ],
};

export default topic;
