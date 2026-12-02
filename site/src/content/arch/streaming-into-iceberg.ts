// C7 production board. Our design from content/claims/c7.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "streaming-into-iceberg",
  workflow: [
    { icon: "kafka", title: "Read the rides" },
    { icon: "store", title: "Write data files" },
    { icon: "iceberg", title: "Commit" },
    { icon: "job", title: "Compact and expire" },
  ],
  scale: "A small setup can be the Kafka Connect sink and one scheduled maintenance job.",
  endsOnNodes: true,
  tiers: [
    // The maintenance job sits between the files and the catalog: both jobs write both, and this order of the
    // tiers and edges is what routes with no crossing on both widths.
    { label: "Apps", nodes: ["docks", "api"] },
    { label: "Kafka", nodes: ["topic"] },
    { label: "Watch", nodes: ["monitor"] },
    { label: "Stream", nodes: ["job"] },
    { label: "Files", nodes: ["files"] },
    { label: "Upkeep", nodes: ["maint"] },
    { label: "Catalog", nodes: ["catalog"] },
    { label: "Serving", nodes: ["dash", "engine"] },
  ],
  nodes: [
    { id: "docks", icon: "device", name: "Dock app", role: "ride ended", job: "Each dock sends its finished rides, and each hour the list of event ids it recorded, which lands in a table of its own.", at: [0, 1], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "api", icon: "api", name: "Ingest API", role: "event id", job: "Writes each ride, with its event id, to the topic.", at: [1, 1], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "topic", icon: "kafka", name: "Ride topic", role: "ride-ended", job: "Holds the rides so a restarted job can read them again. Keep them well beyond the worst outage.", at: [2, 1], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "job", icon: "flink", name: "Flink job", role: "checkpoints", job: "Writes data files, then commits them through the catalog after a successful checkpoint.", at: [3, 1], cards: ["iceberg--flink-commit-after-checkpoint"] },
    { id: "maint", icon: "job", name: "Maintenance job", role: "one at a time", job: "Compacts files, expires snapshots and commits through the catalog. It also checks each hour's rides against the dock reports and writes the hour's status.", at: [4, 1], cards: ["iceberg--flink-maintenance-one-at-a-time"] },
    { id: "files", icon: "store", name: "Data files", role: "object store", job: "The files that hold the rows. A reader reads only the ones its snapshot names.", at: [4, 0], cards: ["iceberg--readers-consistent-snapshot"] },
    { id: "catalog", icon: "database", name: "Table catalog", role: "current version", job: "Points at the table's current metadata. A commit swaps that pointer atomically.", at: [4, 2], cards: ["iceberg--commit-atomic-replace"] },
    { id: "engine", icon: "service", name: "Query service", role: "query engine", job: "Reads the catalog for one snapshot, then the files that snapshot names.", at: [5, 1], cards: ["iceberg--readers-consistent-snapshot"] },
    { id: "dash", icon: "web", name: "Dashboard app", role: "rides per hour", job: "Shows rides per station, whether each hour is provisional or final, and each final hour's checked count.", at: [6, 1], cards: ["iceberg--readers-consistent-snapshot"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Watches the age of the last successful commit from the job, and the lag at the topic, which still shows when the job is down.", at: [3, 2], cards: ["iceberg--flink-commit-age-metric"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "job", to: "monitor", kind: "control" },
    { from: "maint", to: "files", kind: "data" },
    { from: "api", to: "topic", kind: "data" },
    { from: "files", to: "engine", kind: "data" },
    { from: "docks", to: "api", kind: "data" },
    { from: "maint", to: "catalog", kind: "control" },
    { from: "job", to: "catalog", kind: "control" },
    { from: "catalog", to: "engine", kind: "data" },
    { from: "topic", to: "job", kind: "data" },
    { from: "engine", to: "dash", kind: "data" },
    { from: "job", to: "files", kind: "data" },
    // Lag is also read at the topic, so a dead job cannot silence it.
    { from: "topic", to: "monitor", kind: "control" },
  ],
};

export default topic;
