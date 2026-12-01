// H3 production board. Our design from content/claims/h3.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "object-block-local-storage",
  workflow: [
    { icon: "postgres", title: "Keep the rides" },
    { icon: "s3", title: "Store the files" },
    { icon: "spark", title: "Run the nightly job" },
    { icon: "store", title: "Throw the scratch away" },
  ],
  scale: "A small setup needs less: one managed database and one bucket, with no self-run volume or local disk to look after.",
  endsOnNodes: true,
  tiers: [
    // This order, with the API first, is one that crosses no wires on a phone.
    { label: "Apps", nodes: ["api", "app"] },
    { label: "Intake", nodes: ["topic", "landing"] },
    { label: "Database", nodes: ["rides", "backup"] },
    { nodes: ["bucket"] },
    { label: "Nightly job", nodes: ["spark", "scratch"] },
    { nodes: ["report"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "riders", job: "Sends each ride request.", at: [0, 0], cards: ["aws--s3-object-key-unique"] },
    { id: "api", icon: "api", name: "Ride API", role: "takes requests", job: "Writes the ride to the database and sends ride events.", at: [1, 0], cards: ["aws--ebs-primary-storage-database"] },
    { id: "topic", icon: "queue", name: "Ride events topic", role: "event stream", job: "Holds ride events until the consumer has read them.", at: [2, 0], cards: ["aws--s3-request-rate-per-prefix"] },
    { id: "landing", icon: "job", name: "Landing consumer", role: "batches events", job: "Writes the events to the bucket as batched raw files.", at: [3, 0], cards: ["aws--s3-request-rate-per-prefix"] },
    { id: "rides", icon: "postgres", name: "PostgreSQL on Amazon EBS", role: "on EC2", job: "Holds the ride database on an Amazon EBS volume.", at: [1, 1], cards: ["aws--ebs-primary-storage-database"] },
    { id: "backup", icon: "job", name: "Backup task", role: "scheduled", job: "Reads PostgreSQL and writes database backups to the bucket.", at: [2, 1], cards: ["postgres--pg16-snapshot-replays-wal"] },
    { id: "bucket", icon: "s3", name: "Amazon S3", role: "one bucket", job: "Raw files, result objects and database backups.", at: [3, 1], cards: ["aws--s3-az-redundancy"] },
    { id: "report", icon: "web", name: "Report app", role: "reads results", job: "Reads the day's result objects.", at: [4, 1], cards: ["aws--s3-strong-read-after-write"] },
    { id: "spark", icon: "spark", name: "Spark job", role: "nightly", job: "Reads the raw files and writes the day's result objects.", at: [3, 2], cards: ["spark--local-dir-scratch"] },
    { id: "scratch", icon: "store", name: "Instance store", role: "scratch disk", job: "Holds the files the Spark job writes while it works.", at: [4, 2], cards: ["aws--ec2-instance-store-use"] },
  ],
  // The order matters to the router. Each arrow points the way the data moves.
  edges: [
    { from: "app", to: "api", label: "requests", kind: "data" },
    { from: "api", to: "topic", label: "events", kind: "data" },
    { from: "topic", to: "landing", kind: "data" },
    { from: "api", to: "rides", label: "rides", kind: "data" },
    { from: "landing", to: "bucket", label: "batches", kind: "data" },
    { from: "rides", to: "backup", kind: "data" },
    { from: "backup", to: "bucket", label: "backups", kind: "data" },
    { from: "bucket", to: "report", kind: "data" },
    { from: "bucket", to: "spark", kind: "data" },
    { from: "spark", to: "bucket", kind: "data" },
    { from: "spark", to: "scratch", label: "scratch", kind: "data" },
  ],
};

export default topic;
