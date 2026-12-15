import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "full-and-incremental-loads",
  spread: true,
  workflow: [
    { icon: "postgres", title: "Lock the watermark" },
    { icon: "postgres", title: "Read what changed" },
    { icon: "postgres", title: "Upsert and advance" },
    { icon: "job", title: "Reconcile per ride" },
  ],
  scale:
    "A small setup can run extract and load in one scheduled Lambda function, and replace a small table weekly instead of reconciling it.",
  nodes: [
    { id: "web", icon: "web", name: "Rider web app", role: "riders", job: "Sends the start and end of a ride.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "service", job: "Writes the ride, its version and its updated time.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "db", icon: "postgres", name: "App database", role: "primary", job: "Holds the rides the application writes.", at: [2, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "recon", icon: "job", name: "Reconcile job", role: "nightly", job: "One warehouse transaction: takes the watermark lock first, then verifies a complete primary read before marking missing rides deleted, adds missed ones, logs conflicts and commits.", at: [3, 0], cards: ["postgres--pg16-for-update-locks-rows"] },
    { id: "check", icon: "job", name: "Check job", role: "scheduled", job: "Reads the watermark and the conflicts log. A source signal tells it whether the watermark should have moved.", at: [4, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "oncall", icon: "alert", name: "Alerting", role: "tells a person", job: "Raises a notice for a watermark that stopped or a new conflict.", at: [5, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "wh", icon: "postgres", name: "Warehouse", role: "copy, watermark", job: "Holds the rides copy, the watermark and the conflicts log.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "load", icon: "job", name: "Load job", role: "same run", job: "Second phase of the same transaction: upserts rides, advances the watermark and logs conflicts, then commits.", at: [5, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "repl", icon: "postgres", name: "Replication", role: "database", job: "Sends the primary's changes to the replica, some time later.", at: [2, 2], cards: ["postgres--pg16-hot-standby-eventually-consistent"] },
    { id: "replica", icon: "postgres", name: "Read replica", role: "may lag", job: "Serves the extract's reads, so the primary does not.", at: [3, 2], cards: ["postgres--pg16-hot-standby-eventually-consistent"] },
    { id: "extract", icon: "job", name: "Extract job", role: "scheduled", job: "First phase of one warehouse transaction: locks the watermark, then reads changed rides from the replica. Writes nothing to the source.", at: [4, 2], cards: ["postgres--pg16-for-update-locks-rows"] },
    { id: "staging", icon: "postgres", name: "Staging", role: "changed rows", job: "Holds the rows of this run before they are merged.", at: [5, 2], cards: ["postgres--pg16-transaction-atomic"] },
  ],
  edges: [
    { from: "web", to: "api", label: "rides", kind: "data" },
    { from: "api", to: "db", label: "write", kind: "data" },
    { from: "db", to: "repl", kind: "data" },
    { from: "repl", to: "replica", label: "apply", kind: "data" },
    { from: "replica", to: "extract", label: "read", kind: "data" },
    { from: "wh", to: "extract", label: "read", kind: "control" },
    { from: "extract", to: "staging", label: "write", kind: "data" },
    { from: "staging", to: "load", label: "read", kind: "data" },
    { from: "load", to: "wh", label: "merge", kind: "data" },
    { from: "db", to: "recon", label: "read", kind: "schedule" },
    { from: "recon", to: "wh", label: "update", kind: "schedule" },
    { from: "wh", to: "check", label: "read", kind: "control" },
    { from: "check", to: "oncall", label: "alert", kind: "control" },
  ],
};

/**
 * How the finance report reads the warehouse, as the deck's "Reporting" board. Not in the index. The Reporting API, its
 * cache and the Finance web app are drawn only here: with them the production board keeps one crossing at both widths,
 * db>repl over wh>report, and no placement of its nodes removes it (DL-48; results/open-fixes/item3/boards-b.md).
 */
export const reportingBoard: TopicArch = {
  ...topic,
  slug: "full-and-incremental-loads-reporting",
  scale: undefined,
  nodes: [
    { ...topic.nodes.find((n) => n.id === "wh")!, at: [0, 0] },
    { id: "report", icon: "api", name: "Reporting API", role: "service", job: "On a cache miss reads totals and the watermark, and fills the cache.", at: [1, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Report cache", role: "assumed 5 min", job: "Keeps totals and their read-up-to time for an assumed 5 minutes.", at: [2, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "finance", icon: "web", name: "Finance web app", role: "readers", job: "Shows reports labelled read up to the watermark, not complete up to it.", at: [1, 1], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "wh", to: "report", label: "read", kind: "data" },
    { from: "report", to: "cache", label: "fill", kind: "data" },
    { from: "report", to: "finance", label: "show", kind: "data" },
  ],
};

export default topic;
