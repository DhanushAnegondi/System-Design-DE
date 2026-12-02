// E2 production board. Our design from content/claims/e2.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "catalogs",
  workflow: [
    { icon: "glue", title: "Find the table" },
    { icon: "lake-formation", title: "Check permission" },
    { icon: "s3", title: "Read the files" },
    { icon: "iceberg", title: "Commit one pointer" },
  ],
  scale: "A small team can run one Glue catalog, let IAM decide who reads which bucket and keep one writer per table, and add Lake Formation when a person may read one table but not its neighbour.",
  endsOnNodes: true,
  // The two rides writers share one node: drawn apart, their arrows would meet in one head on a phone.
  tiers: [
    { label: "Riders writer", nodes: ["sync"] },
    { label: "Catalog", nodes: ["crawler", "catalog"] },
    { label: "Rides writers", nodes: ["rides"] },
    { label: "Storage", nodes: ["s3"] },
    { label: "Compute", nodes: ["athena"] },
    { label: "Governance", nodes: ["lf"] },
    { label: "Consumers", nodes: ["analyst"] },
  ],
  nodes: [
    { id: "sync", icon: "job", name: "Sign-up sync job", role: "writes riders", job: "Writes riders files and commits once a night. It is the only writer of that table and never adds back a rider on the deletion list.", at: [4, 0], cards: ["iceberg--spark-snapshot-property"] },
    { id: "rides", icon: "job", name: "Load and delete jobs", role: "write rides", job: "Each writes rides files, then commits if the version ID is unchanged. The delete job keeps a request open until its recheck.", at: [0, 2], cards: ["iceberg--glue-optimistic-locking", "iceberg--delete-isolation-serializable-default"] },
    { id: "crawler", icon: "glue", name: "Raw folder crawler job", role: "raw entries only", job: "Makes catalog entries for the raw folders, never for the Iceberg tables: their writers own the entry and its pointer.", at: [1, 0], cards: ["aws--glue-crawler-populates-catalog"] },
    { id: "catalog", icon: "glue", name: "Glue Data Catalog", role: "table pointers", job: "Names the tables and holds each one's pointer to its current metadata and a version ID that a commit must still match.", at: [1, 1], cards: ["iceberg--glue-optimistic-locking"] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "table files", job: "Holds the data and metadata files of both tables. The analyst has no direct permission on this bucket.", at: [4, 2], cards: ["aws--lf-unmanaged-goes-to-s3"] },
    { id: "athena", icon: "athena", name: "Amazon Athena", role: "query engine", job: "Asks the catalog for the table, asks Lake Formation for temporary access, then reads the files.", at: [2, 2], cards: ["aws--lf-temporary-data-access"] },
    { id: "lf", icon: "lake-formation", name: "Lake Formation service", role: "grants and access", job: "Decides who may see a table entry and gives the engine temporary access to the files of a registered location.", at: [2, 1], cards: ["aws--lf-checks-before-metadata"] },
    { id: "analyst", icon: "person", name: "Analysts", role: "ride totals only", job: "Send queries to Athena. The new analyst is granted rides, not riders, and has no direct bucket permission.", at: [3, 2], cards: ["aws--lf-grant-and-register"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "athena", to: "catalog", kind: "control", label: "asks" },
    { from: "catalog", to: "lf", kind: "control" },
    { from: "sync", to: "s3", kind: "data" },
    { from: "rides", to: "catalog", kind: "control", label: "commit" },
    { from: "sync", to: "catalog", kind: "control" },
    { from: "athena", to: "lf", kind: "control" },
    { from: "rides", to: "s3", kind: "data" },
    { from: "crawler", to: "catalog", kind: "control" },
    { from: "analyst", to: "athena", kind: "control" },
    { from: "s3", to: "athena", kind: "data", label: "files" },
  ],
};

export default topic;
