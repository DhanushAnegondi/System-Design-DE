// C4 production board. Our design from content/claims/c4.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "event-time-watermarks",
  workflow: [
    { icon: "api", title: "Stamp the ride time" },
    { icon: "flink", title: "Count by watermark" },
    { icon: "postgres", title: "Rebuild final counts" },
    { icon: "alert", title: "Watch late events" },
  ],
  scale: "A small setup can be one job and one database.",
  endsOnNodes: true,
  tiers: [
    // This order within each tier, and of the edges, is what routes best.
    { label: "Source", nodes: ["docks", "api", "topic"] },
    { label: "Processing", nodes: ["writer", "flink"] },
    { label: "Storage", nodes: ["db"] },
    { label: "Repair", nodes: ["nightly"] },
    { label: "Serving", nodes: ["dash", "web"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "docks", icon: "web", name: "Dock sensors", role: "ride ended", job: "Stamp each ride end with the dock's clock and send it, late when the signal is weak. In our design each also reports its slot's event ids.", at: [0, 1], cards: ["flink--event-time-on-producing-device"] },
    { id: "api", icon: "api", name: "Ingest API", role: "with rejects table", job: "Our rule: it refuses an event time more than 5 minutes ahead of its own clock and writes it to its rejects table.", at: [1, 1], cards: ["flink--event-time-on-producing-device"] },
    { id: "topic", icon: "kafka", name: "Ride topic", role: "ride-ended", job: "Holds the accepted ride events in partitions. Our dock reports go on their own topic.", at: [2, 1], cards: ["flink--kafka-per-partition-watermarks"] },
    { id: "writer", icon: "api", name: "Raw event writer", role: "one per id", job: "Keeps one event per event_id, and the dock reports. Repeats are ignored. Our rule: changed content is kept for review.", at: [3, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "flink", icon: "flink", name: "Flink live job", role: "watermarks", job: "Counts rides per station in event-time windows, writes live counts and keeps late events.", at: [3, 1], cards: ["flink--watermark-is-max-minus-bound"] },
    { id: "nightly", icon: "api", name: "Nightly job", role: "repairs counts", job: "Our repair: it checks dock reports and conflicts, then rebuilds recent, provisional and listed slots from raw events.", at: [5, 1], cards: ["flink--event-time-determinism-limit"] },
    { id: "db", icon: "postgres", name: "Ride database", role: "PostgreSQL", job: "Holds raw events, dock reports, conflicts, live counts, late events and final counts. Our rule: the live job never writes the final table.", at: [4, 1], cards: ["flink--late-firing-updates-result"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "final first", job: "Returns the final count where there is one, otherwise the live count.", at: [4, 0], cards: ["flink--late-firing-updates-result"] },
    { id: "web", icon: "web", name: "Street team app", role: "readers", job: "Shows rides per station in 5 minute slots.", at: [5, 0], cards: ["flink--window-created-on-first-element"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Reads the job's watermark and late-event metrics and compares the count tables.", at: [3, 2], cards: ["flink--metric-current-input-watermark"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "db", to: "dash", kind: "data" },
    { from: "db", to: "monitor", kind: "control" },
    { from: "docks", to: "api", kind: "data" },
    { from: "nightly", to: "db", kind: "data" },
    { from: "writer", to: "db", kind: "data" },
    { from: "flink", to: "db", kind: "data" },
    { from: "flink", to: "monitor", kind: "control" },
    { from: "topic", to: "flink", kind: "data" },
    { from: "topic", to: "writer", kind: "data" },
    { from: "api", to: "topic", kind: "data" },
    { from: "dash", to: "web", kind: "data" },
    { from: "db", to: "nightly", kind: "data" },
  ],
};

export default topic;
