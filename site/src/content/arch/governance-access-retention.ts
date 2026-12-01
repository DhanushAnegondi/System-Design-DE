// E5 production board. Our design from content/claims/e5.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "governance-access-retention",
  workflow: [
    { icon: "web", title: "A rider asks to be deleted" },
    { icon: "job", title: "The delete job deletes the rows" },
    { icon: "job", title: "The maintenance job expires and removes" },
    { icon: "s3", title: "Data events go to a locked log" },
  ],
  scale: "A small team can run one role per job and one daily check by hand, but turn on data events for rider data buckets on day one: events turned on later miss the past.",
  endsOnNodes: true,
  tiers: [
    { label: "Inputs", nodes: ["raw", "list", "privacy"] },
    { label: "Jobs", nodes: ["upkeep", "load", "delete"] },
    { label: "Tables", nodes: ["tables"] },
    { label: "Read and audit", nodes: ["athena", "trail", "audit"] },
  ],
  nodes: [
    { id: "privacy", icon: "web", name: "Privacy web app", role: "takes requests", job: "A rider asks here to be deleted. The app writes the request, with its time, to the deletion list and holds no rider data of its own.", at: [0, 0], cards: ["aws--iam-grant-only-required"] },
    { id: "list", icon: "database", name: "Deletion list table", role: "request record", job: "One entry per rider who asked to be deleted, with the request time and an open or closed mark. Closed entries stay, so a rollback to an earlier snapshot can be followed by a new delete.", at: [0, 1], cards: ["iceberg--spark-rollback-to-snapshot"] },
    { id: "delete", icon: "job", name: "Delete job", role: "deletes by request", job: "Reads the deletion list, deletes the rows from rides on Spark with copy-on-write, and deletes again until the request closes.", at: [1, 0], cards: ["iceberg--write-delete-mode-default", "aws--athena-iceberg-delete-merge-on-read"] },
    { id: "load", icon: "job", name: "Load and sync jobs", role: "write rides and riders", job: "The load job lands raw files and builds rides, dropping the rows of listed riders. The nightly sign-up sync job alone writes riders and removes a rider once the request closes.", at: [1, 1], cards: ["aws--iam-grant-only-required"] },
    { id: "upkeep", icon: "job", name: "Maintenance job", role: "expires and removes", job: "Each day expires snapshots older than 5 days, deletes old object versions by id and rewrites a raw file that holds a listed rider.", at: [1, 2], cards: ["iceberg--expire-default-five-days", "aws--s3-delete-version-id-permanent"] },
    { id: "raw", icon: "s3", name: "Raw ride files", role: "S3 folder", job: "The files the load job lands. Table expiry does not touch them, so they have a clock of their own.", at: [0, 2], cards: ["aws--s3-versioning-delete-marker"] },
    { id: "tables", icon: "iceberg", name: "Iceberg tables on S3", role: "rides and riders", job: "A delete makes a new snapshot, and the old snapshot keeps the old files until it is expired.", at: [2, 1], cards: ["iceberg--compaction-keeps-old-files", "iceberg--expire-snapshots-keeps-needed-files"] },
    { id: "athena", icon: "athena", name: "Amazon Athena", role: "query engine", job: "Reads the tables for analysts with the temporary credentials of their read role. Its DELETE writes delete files, so rider deletes never run here.", at: [3, 1], cards: ["aws--lf-getobject-trace-role", "aws--athena-iceberg-delete-merge-on-read"] },
    { id: "trail", icon: "service", name: "Audit trail service", role: "records data events", job: "Records each S3 object read once data events are on for the bucket. With Lake Formation credentials the record names the role that started the query.", at: [3, 2], cards: ["aws--cloudtrail-data-events-off", "aws--lf-getobject-trace-role"] },
    { id: "audit", icon: "s3", name: "Audit log storage", role: "Object Lock bucket", job: "Holds the logs in compliance mode, so no user can delete or change a log during its retention period. Logs hold ids, never emails.", at: [4, 2], cards: ["aws--s3-object-lock-compliance", "aws--cloudtrail-log-validation"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "privacy", to: "list", kind: "control", label: "request" },
    { from: "list", to: "load", kind: "control" },
    { from: "list", to: "delete", kind: "control" },
    { from: "raw", to: "load", kind: "data" },
    { from: "load", to: "tables", kind: "data", label: "writes" },
    { from: "upkeep", to: "tables", kind: "schedule", label: "expires" },
    { from: "delete", to: "tables", kind: "control", label: "deletes" },
    { from: "upkeep", to: "raw", kind: "schedule", label: "rewrites" },
    { from: "tables", to: "athena", kind: "data", label: "reads" },
    { from: "tables", to: "trail", kind: "data", label: "events" },
    { from: "trail", to: "audit", kind: "data", label: "logs" },
  ],
};

export default topic;




