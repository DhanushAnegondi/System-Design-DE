// D2 production board. Our design from content/claims/d2.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "pipeline-tests-write-audit-publish",
  workflow: [
    { icon: "web", title: "Seal the batch" },
    { icon: "job", title: "Write to staging" },
    { icon: "job", title: "Audit it" },
    { icon: "database", title: "Publish once" },
  ],
  scale: "A small team can use one database: write each attempt to its own staging table, audit it from a scheduled script, and publish in one transaction.",
  endsOnNodes: true,
  tiers: [
    // Order inside a tier is the phone's left-to-right order: chosen so every arrow finds a clear route there.
    { label: "Ride app", nodes: ["files", "app"] },
    { label: "Stage and audit", nodes: ["loader", "staging", "audit"] },
    { label: "Publish", nodes: ["main", "publisher", "results"] },
    { label: "Read", nodes: ["billing", "alert"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Ride app", role: "sends the day", job: "Sends the rides of one day as files, and seals a manifest for the day and revision with the ride count and a checksum.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "files", icon: "store", name: "Ride files", role: "and manifest", job: "Hold what the app sent. A later correction arrives as a new revision of the whole day.", at: [1, 1], cards: ["aws--s3-strong-read-after-write"] },
    { id: "loader", icon: "job", name: "Load job", role: "one attempt", job: "Reads the files and writes each attempt into its own staging table or branch, named with a new attempt id.", at: [2, 1], cards: ["iceberg--spark-wap-branch-conf"] },
    { id: "staging", icon: "database", name: "Staging", role: "table or branch", job: "Holds one attempt's rows, which no reader reads. A failed attempt stays here as evidence, until it is cleaned up.", at: [3, 1], cards: ["iceberg--audit-branch-writes-independent"] },
    { id: "audit", icon: "job", name: "Audit job", role: "checks staging", job: "Compares the stored rows with the manifest, then runs the checks on staging. Writes one verdict: pass, or held (a zero-ride manifest is held too).", at: [3, 2], cards: ["dbt--data-test-passes-on-zero-rows"] },
    { id: "results", icon: "database", name: "Verdict table", role: "pass or fail", job: "The verdict of each attempt and its failing counts, kept so a person can look at them.", at: [4, 2], cards: ["dbt--build-warn-does-not-skip"] },
    { id: "publisher", icon: "job", name: "Publisher", role: "alone writes main", job: "After a pass, raises the day's revision and replaces its rows in one transaction, or fast-forwards main on Iceberg.", at: [4, 1], cards: ["iceberg--audit-then-fast-forward-main"] },
    { id: "main", icon: "database", name: "Main table", role: "what readers see", job: "Holds the published days and each day's publication revision. A day not yet published shows no number.", at: [5, 1], cards: ["postgres--pg19-transaction-visible-at-once"] },
    { id: "billing", icon: "job", name: "Billing job", role: "reads main", job: "Reads main at 06:00 with the day's publication revision, and is told when a day it read changes revision.", at: [6, 1], cards: ["postgres--pg19-read-committed-two-selects"] },
    { id: "alert", icon: "alert", name: "Alert job", role: "pages a person", job: "Reads the verdicts and pages someone when an audit fails or holds a day.", at: [6, 2], cards: ["dbt--build-test-failure-skips-downstream"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "files", kind: "data" },
    { from: "files", to: "loader", kind: "data" },
    { from: "loader", to: "staging", kind: "data" },
    { from: "staging", to: "audit", kind: "data" },
    { from: "audit", to: "results", kind: "data" },
    { from: "staging", to: "publisher", kind: "data" },
    { from: "files", to: "audit", kind: "data" },
    { from: "results", to: "publisher", kind: "control" },
    { from: "publisher", to: "main", kind: "data" },
    { from: "main", to: "billing", kind: "data" },
    { from: "results", to: "alert", kind: "control" },
  ],
};

export default topic;
