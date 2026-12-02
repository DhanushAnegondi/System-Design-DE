// I3 production board. Our design from content/claims/i3.md; the Flink flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "slow-pipeline-incident",
  workflow: [
    { icon: "flink", title: "Read each subtask" },
    { icon: "job", title: "Hold, do not restart" },
    { icon: "flink", title: "Run a second job" },
    { icon: "postgres", title: "Compare, then switch" },
  ],
  scale: "The part that fails is marked red: one subtask of the old job takes more than it can count.",
  endsOnNodes: true,
  tiers: [
    // The order of the tiers, and of the edges, is what routes with no crossing on both widths.
    { label: "Source", nodes: ["app"] },
    { label: "Transport", nodes: ["topic"] },
    { label: "Raw copy", nodes: ["loader", "raw"] },
    { label: "Watch", nodes: ["alerting"] },
    { label: "Processing", nodes: ["old", "fresh"] },
    { label: "Storage", nodes: ["live", "second"] },
    { label: "Consumers", nodes: ["map"] },
  ],
  nodes: [
    { id: "app", icon: "device", name: "Ride app", role: "ride ended", job: "Writes one event to the topic when a ride ends.", at: [0, 1], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "topic", icon: "kafka", name: "Ride-ended topic", role: "kept for retention", job: "Holds the events. Its retention is how long a lagging job has to read them.", at: [1, 1], cards: ["kafka--retention-hours-default"] },
    { id: "loader", icon: "job", name: "Raw loader job", role: "copies every event", job: "A second consumer of the topic. Writes each event once, by event id, to the raw copy.", at: [1, 2], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "raw", icon: "postgres", name: "Raw events table", role: "one row per event id", job: "The copy the compare counts against. It is behind when its loader is behind.", at: [0, 2], cards: ["flink--kafka-source-start-from-timestamp"] },
    { id: "old", icon: "flink", name: "Old Flink job", role: "one subtask at its limit", job: "Counts rides per station and minute with eight subtasks. The subtask that gets station S7 is busy all the time.", at: [2, 1], cards: ["flink--webui-per-subtask-busy"], failing: true },
    { id: "fresh", icon: "flink", name: "New Flink job", role: "splits the hot key", job: "Starts beside the old job from 16:50, with its own state and consumer group id, and writes only to the new table.", at: [2, 0], cards: ["flink--local-global-two-stages"] },
    { id: "live", icon: "postgres", name: "Live counts table", role: "written by the old job", job: "One row per station and minute, with an upsert sink. Only the old job writes it.", at: [3, 1], cards: ["flink--jdbc-upsert-with-primary-key"] },
    { id: "second", icon: "postgres", name: "New counts table", role: "written by the new job", job: "Same key as the live table, from 17:00. Only the new job writes it, and the map reads it only after the switch.", at: [3, 0], cards: ["flink--jdbc-no-connector-for-2-3"] },
    { id: "map", icon: "web", name: "Station map app", role: "reads one view", job: "Reads the view station_counts, never a table. The switch is one statement on the view.", at: [4, 0], cards: ["postgres--pg16-create-or-replace-view"] },
    { id: "alerting", icon: "alert", name: "Metrics alerting", role: "pages on-call", job: "Reads each job's busy time per subtask, back pressure and checkpoint counts, and pages the on-call person. The arrow shows the old job.", at: [2, 2], cards: ["flink--metric-busy-idle-backpressured"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn. The new table's read by the map is a control
  // edge, so its arrowhead stays apart from the live table's.
  edges: [
    { from: "app", to: "topic", kind: "data" },
    { from: "topic", to: "loader", kind: "data" },
    { from: "loader", to: "raw", kind: "data" },
    { from: "topic", to: "old", kind: "data" },
    { from: "topic", to: "fresh", kind: "data" },
    { from: "old", to: "live", kind: "data" },
    { from: "fresh", to: "second", kind: "data" },
    { from: "second", to: "map", kind: "control" },
    { from: "live", to: "map", kind: "data" },
    { from: "old", to: "alerting", kind: "control" },
  ],
};

export default topic;
