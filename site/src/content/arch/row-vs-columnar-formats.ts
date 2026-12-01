// A0 production board. Our design from content/claims/a0.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "row-vs-columnar-formats",
  workflow: [
    { icon: "api", title: "Write one ride" },
    { icon: "store", title: "Keep the raw file" },
    { icon: "job", title: "Convert with receipts" },
    { icon: "web", title: "Scan two columns" },
  ],
  scale: "A small setup needs less: the raw files, one converter run on a schedule, and checks on field names and record counts. Skip the event topic if files already arrive from the sender.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "api", "appdb"] },
    { label: "Landing", nodes: ["topic", "lander", "raw"] },
    { label: "Convert", nodes: ["registry", "convert", "table"] },
    { label: "Readers", nodes: ["finance", "check"] },
  ],
  nodes: [
    { id: "rider", icon: "web", name: "Rider app", role: "ends a ride", job: "Sends each ride as it ends.", at: [0, 1], cards: ["spark--json-one-object-per-line"] },
    { id: "api", icon: "api", name: "Ride API", role: "one ride at a time", job: "Saves the ride with a note to send it (an outbox), then sends it as an Avro event.", at: [0, 2], cards: ["avro--binary-omits-names-types"] },
    { id: "appdb", icon: "database", name: "App database", role: "live rides", job: "Holds each ride for the product.", at: [1, 2], cards: ["avro--binary-omits-names-types"] },
    { id: "topic", icon: "queue", name: "Event topic", role: "Avro events", job: "Carries one ride per event to whoever needs it.", at: [0, 0], cards: ["iceberg--spec-avro-row-oriented"] },
    { id: "lander", icon: "job", name: "Landing consumer", role: "writes files", job: "Collects events into files and writes each file once. It keeps running during a repair.", at: [1, 0], cards: ["avro--blocks-compressed-sync-markers"] },
    { id: "raw", icon: "store", name: "Raw files", role: "never changed", job: "Keeps every file as delivered, so a table can be rebuilt.", at: [2, 0], cards: ["avro--schema-stored-with-file"] },
    { id: "registry", icon: "service", name: "Schema registry", role: "schema versions", job: "Holds the schema versions and checks each new one. The data team picks the version the converter uses.", at: [2, 2], cards: ["aws--glue-registry-backward-changes"] },
    { id: "convert", icon: "job", name: "Convert job", role: "one instance", job: "Converts files that have no receipt, and writes rows and receipt in one commit.", at: [2, 1], cards: ["aws--firehose-conversion-drops-unlisted"] },
    { id: "table", icon: "database", name: "Rides table", role: "rows and receipts", job: "Parquet rows that name their raw file, with one receipt per file, in a store that commits both together.", at: [3, 1], cards: ["parquet--row-group-column-chunk"] },
    { id: "finance", icon: "web", name: "Finance app", role: "fare report", job: "Sums the fare through a query engine and writes nothing.", at: [4, 1], cards: ["aws--athena-only-needed-columns"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts only", job: "Compares raw files with the table: unlisted fields, nulls, record counts, small files.", at: [4, 0], cards: ["aws--athena-small-columnar-files"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn, and this one leaves no two arrows crossing.
  edges: [
    { from: "table", to: "check", kind: "control" },
    { from: "topic", to: "lander", kind: "data" },
    { from: "api", to: "appdb", kind: "data" },
    { from: "rider", to: "api", label: "ride", kind: "data" },
    { from: "raw", to: "check", kind: "control" },
    { from: "raw", to: "convert", kind: "data" },
    { from: "table", to: "finance", kind: "data" },
    { from: "api", to: "topic", kind: "data" },
    { from: "lander", to: "raw", kind: "data" },
    { from: "convert", to: "table", kind: "data" },
    { from: "registry", to: "convert", kind: "control" },
  ],
};

export default topic;
