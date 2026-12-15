// G7 production board. Our design from content/claims/g7.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "delete-a-user-everywhere",
  workflow: [
    { icon: "web", title: "A rider asks to be deleted" },
    { icon: "store", title: "The id goes on the deletion list" },
    { icon: "job", title: "The job deletes or waits out each copy" },
    { icon: "alert", title: "A daily check proves each copy" },
  ],
  scale: "A small team can keep the registry in one file and run the job and the daily checks by hand, with one owner for each copy and the settings check run before every release.",
  endsOnNodes: true,
  tiers: [
    // Order inside a tier is the phone's left to right order: the job is last in Control, so the one arrow to Safety can run on the right rail.
    { label: "Stream, lake, warehouse", nodes: ["kafka", "lake", "warehouse"] },
    { label: "Control", nodes: ["privacy", "registry", "job"] },
    { label: "App", nodes: ["appdb", "cache", "search"] },
    { label: "Safety", nodes: ["safety"] },
  ],
  nodes: [
    { id: "privacy", icon: "web", name: "Privacy web app", role: "takes requests", job: "A rider asks here to be deleted. Through its API the app writes the erasure request and the deletion list entry, and nothing else.", at: [0, 1], cards: ["aws--iam-grant-only-required"] },
    { id: "registry", icon: "store", name: "Registry and list store", role: "copies, requests, list", job: "Holds the registry of copies (a file in version control), the request rows, the job's one row per request and copy, and the deletion list, which no restore of a protected database can roll back.", at: [1, 1], cards: ["iceberg--spark-rollback-to-snapshot"] },
    { id: "job", icon: "job", name: "Erasure job", role: "deletes and checks", job: "Reads the registry as it stood when the request opened, runs each copy's delete step, deletes the cache key again after one TTL, runs the daily checks and records each copy's state. It is the only writer of that state.", at: [2, 1], cards: ["postgres--pg16-vacuum-removes-dead-versions", "aws--elasticache-ttl-expires-key"] },
    { id: "kafka", icon: "kafka", name: "Kafka topics", role: "events by rider id", job: "Events leave with their log file after the roll and retention periods, not one by one. The job does not delete from a topic: it waits out the clocks and checks the topic.", at: [0, 0], cards: ["kafka--retention-hours-default", "kafka--log-roll-hours-default"] },
    { id: "lake", icon: "s3", name: "Raw and lake files", role: "S3 and Iceberg", job: "Raw files hold many riders each, so the job writes a file again without the rider and deletes the old versions by id. Table files go after snapshot expiry, as on the governance page.", at: [1, 0], cards: ["iceberg--expire-default-five-days", "aws--s3-delete-version-id-permanent"] },
    { id: "warehouse", icon: "snowflake", name: "Snowflake tables", role: "warehouse and copies", job: "The job deletes by id in the change log, the connector tables, the tables dbt builds, the snapshot tables and the rollback schema. Time Travel and Fail-safe then run their clocks.", at: [2, 0], cards: ["snowflake--fail-safe-7-days", "snowflake--time-travel-default-one-day"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "The job deletes the rider's rows by id. The row is hidden at commit, and a vacuum after the open transactions end can remove the old version.", at: [0, 2], cards: ["postgres--pg16-delete-keeps-old-version", "postgres--pg16-version-kept-while-visible"] },
    { id: "cache", icon: "cache", name: "Profile cache", role: "ElastiCache keys", job: "The job deletes the rider's profile key at once and again one TTL later, so a fill that began before the first delete cannot stay.", at: [1, 2], cards: ["aws--elasticache-ttl-expires-key", "aws--elasticache-expired-key-not-found"] },
    { id: "search", icon: "store", name: "Search index store", role: "OpenSearch Service", job: "The job deletes by id and checks search. Rebuild from the app database, drop the old index and check that its last snapshot has expired.", at: [2, 2], cards: ["opensearch--deleted-documents-stay-in-segments", "opensearch--snapshots-copy-lucene-files", "aws--opensearch-hourly-snapshots-14-days"] },
    { id: "safety", icon: "store", name: "Backup and log storage", role: "RDS and CloudWatch", job: "Automated database backups and application log groups. Nothing in them is edited: each runs its retention clock, and the job checks the settings.", at: [3, 1], cards: ["aws--rds-automated-backup-retention-period", "aws--cloudwatch-logs-retention-indefinite"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "privacy", to: "registry", kind: "control", label: "request" },
    { from: "registry", to: "job", kind: "control", label: "reads" },
    { from: "job", to: "registry", kind: "control", label: "records" },
    { from: "job", to: "appdb", kind: "control" },
    { from: "job", to: "cache", kind: "control" },
    { from: "job", to: "search", kind: "control" },
    { from: "job", to: "kafka", kind: "control" },
    { from: "job", to: "lake", kind: "control" },
    { from: "job", to: "warehouse", kind: "control" },
    { from: "job", to: "safety", kind: "control", label: "checks" },
  ],
};

export default topic;
