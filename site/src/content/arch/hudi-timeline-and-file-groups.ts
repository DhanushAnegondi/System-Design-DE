// A4 production board. Our design from content/claims/a4.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "hudi-timeline-and-file-groups",
  workflow: [
    { icon: "database", title: "Save a refund" },
    { icon: "job", title: "Write the change" },
    { icon: "hudi", title: "Commit to the timeline" },
    { icon: "job", title: "Compact and clean" },
  ],
  scale: "A small setup needs less: one writer job on a copy-on-write table that runs its own cleaning, with no lock and no second job.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["api", "db", "feed"] },
    { label: "Writers", nodes: ["writer", "lock", "services"] },
    { label: "Table", nodes: ["table"] },
    { label: "Readers", nodes: ["engine", "report"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "rides, refunds", job: "Serves the rider web app and writes rides and refunds to the database.", at: [0, 2], cards: ["hudi--upsert-uses-index"] },
    { id: "db", icon: "database", name: "App database", role: "source of truth", job: "Holds the current rides, and records each change.", at: [0, 1], cards: ["hudi--mor-cdc-fit"] },
    { id: "feed", icon: "service", name: "Change publisher", role: "ride changes", job: "Publishes the database's change stream, which the writer job reads.", at: [0, 0], cards: ["hudi--mor-cdc-fit"] },
    { id: "writer", icon: "job", name: "Writer job", role: "upserts", job: "Reads changes and writes base or log files, then completes the commit.", at: [1, 0], cards: ["hudi--upsert-action-by-type"] },
    { id: "lock", icon: "store", name: "Lock storage", role: "one lock file", job: "Taken by both writers under optimistic concurrency control, which Hudi calls currently experimental for multiple writers.", at: [1, 1], cards: ["hudi--storage-based-lock", "hudi--occ-experimental"] },
    { id: "services", icon: "job", name: "Table services job", role: "compact, clean", job: "A second writer. Writes compacted base files and deletes old slices.", at: [1, 2], cards: ["hudi--separate-service-job-is-multiwriting", "hudi--compaction-completes-as-commit"] },
    { id: "table", icon: "hudi", name: "Hudi table", role: "files, timeline", job: "Files and the timeline, kept in object storage.", at: [2, 1], cards: ["hudi--metadata-in-hoodie-dir"] },
    { id: "engine", icon: "service", name: "Query service", role: "reads", job: "Reads committed data with a snapshot or read-optimized query.", at: [3, 1], cards: ["hudi--readers-only-committed"] },
    { id: "report", icon: "api", name: "Report API", role: "fare reports", job: "Returns query results to the reports web app.", at: [4, 1], cards: ["hudi--snapshot-latest-completed"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "alerts", job: "Warns on actions stuck on the timeline and on growing log counts.", at: [3, 2], cards: ["hudi--action-states"] },
  ],
  // Each arrow points the way the data moves; both writers of the table take the lock.
  edges: [
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "feed", kind: "data" },
    { from: "feed", to: "writer", kind: "data" },
    { from: "writer", to: "lock", label: "lock", kind: "control" },
    { from: "services", to: "lock", label: "lock", kind: "control" },
    { from: "writer", to: "table", kind: "data" },
    { from: "services", to: "table", kind: "data" },
    { from: "table", to: "engine", kind: "data" },
    { from: "engine", to: "report", kind: "data" },
    { from: "table", to: "monitor", kind: "control" },
  ],
};

export default topic;
