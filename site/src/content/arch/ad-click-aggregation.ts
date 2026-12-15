// G13 production board. Our design from content/claims/g13.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "ad-click-aggregation",
  workflow: [
    { icon: "web", title: "A partner app sends each event to a collector" },
    { icon: "kafka", title: "The collector writes Kafka and a stream job counts each minute" },
    { icon: "dynamodb", title: "The dashboard reads the counts within seconds" },
    { icon: "iceberg", title: "The raw writer lands every event for the bill" },
    { icon: "snowflake", title: "A daily task recounts the closed day and publishes a version" },
  ],
  scale: "A small network with one collector, one consumer and a daily invoice can skip the stream job and bill from the lake table alone, with a dashboard as old as the lake's commit interval; the stream job and its state are for advertisers who watch within seconds.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["sdk", "collector"] },
    { label: "Log", nodes: ["kafka"] },
    { label: "Process", nodes: ["billing", "rawwriter", "job"] },
    { label: "Store", nodes: ["bill", "raw", "dynamo"] },
    { label: "Serve", nodes: ["dash"] },
  ],
  nodes: [
    { id: "sdk", icon: "web", name: "Partner app", role: "SDK in the app", job: "Shows the ad and sends each impression and each click to a collector, with an event id and an event time it stamps itself. A retry carries the same event id and the original event time (assumed). The record's own Kafka timestamp is not that event time.", at: [0, 0], cards: ["kafka--message-timestamp-create-or-append"] },
    { id: "collector", icon: "api", name: "Collector API", role: "20 collectors", job: "Accepts an event, stamps its receive time and a receipt id, and refuses an event time more than 5 minutes ahead of its own clock. It writes the Kafka topic, and once a minute one manifest row, written to Snowflake beside the billing tables, for each receive minute with the count it accepted.", at: [0, 1], cards: ["kafka--message-timestamp-create-or-append"] },
    { id: "kafka", icon: "kafka", name: "Kafka ad-events topic", role: "32 partitions, keyed by event id", job: "Keeps each record 168 hours by default. Records with the same key go to the same partition, one consumer of a group reads a partition at a time, and the partition count cannot be reduced later.", at: [1, 1], cards: ["kafka--partition-count-consumer-parallelism", "kafka--cannot-reduce-partitions", "kafka--retention-hours-default", "kafka--same-key-same-partition"] },
    { id: "rawwriter", icon: "service", name: "Raw writer", role: "Kafka to the lake", job: "Reads the topic as a plain Kafka consumer and lands each receipt in the raw table. It commits to the table and then moves its offset, so a crash can land a receipt twice. After a new partition appears, a consumer left on the default latest reset can miss that partition's first records.", at: [2, 1], cards: ["kafka--latest-reset-loses-new-partition-records"] },
    { id: "job", icon: "flink", name: "Flink stream job", role: "dedupe and minute windows", job: "Reads the topic with the SDK's event time, drops a repeated event id, counts each ad in one-minute windows and writes the dashboard table every 10 seconds while a window is open. Allowed lateness is 5 minutes, and a later click goes to a side output.", at: [2, 0], cards: ["flink--tumbling-windows-no-overlap", "flink--allowed-lateness-default-zero", "flink--late-data-side-output", "flink--state-ttl-any-keyed-state"] },
    { id: "dynamo", icon: "dynamodb", name: "DynamoDB table", role: "last 120 minutes", job: "Holds each ad-minute for the last 120 minutes. An item expires 180 minutes after its minute, and an expired item can be deleted at any time, typically within a few days. An item up to 1 kilobyte is one write unit, and a partition takes up to 1,000 write units a second.", at: [3, 0], cards: ["aws--dynamodb-ttl-deletes-late", "aws--dynamodb-unit-sizes", "aws--dynamodb-partition-maximum"] },
    { id: "raw", icon: "iceberg", name: "Iceberg raw events table", role: "externally managed", job: "Holds every receipt, written by the raw writer. Snowflake reads it as an externally managed Iceberg table that refreshes automatically, and the billing task reads it at one snapshot id.", at: [3, 1], cards: ["snowflake--iceberg-automated-refresh", "snowflake--iceberg-at-version-snapshot-id"] },
    { id: "billing", icon: "snowflake", name: "Billing and invoice task", role: "two Snowflake tasks", job: "The billing task checks the manifests, recounts the closed day from the raw table by event id and publishes a version in one transaction; a start inside a run is skipped. The invoice task writes the lines of one invoice in one transaction.", at: [2, 2], cards: ["snowflake--task-explicit-transaction", "snowflake--task-one-instance-skips", "snowflake--qualify-filters-window"] },
    { id: "bill", icon: "snowflake", name: "Snowflake billing tables", role: "minutes, versions, invoices", job: "billing_minutes, billing_day, billing_counts, late_unbilled and invoice_lines. A reader joins the minutes to the day's current version, so it sees a version whole.", at: [3, 2], cards: ["snowflake--transaction-failed-statement-stays-open"] },
    { id: "dash", icon: "web", name: "Dashboard and invoice app", role: "reads through its API", job: "Reads the last 120 minutes from the dashboard table, older minutes of an open day from the raw table (labelled provisional), and final days and invoices from the billing tables, through its API. It writes nothing.", at: [4, 1], cards: ["aws--dynamodb-ttl-deletes-late"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "sdk", to: "collector", kind: "data", label: "events" },
    { from: "collector", to: "kafka", kind: "data", label: "writes" },
    { from: "kafka", to: "job", kind: "data", label: "reads" },
    { from: "kafka", to: "rawwriter", kind: "data" },
    { from: "job", to: "dynamo", kind: "data", label: "counts" },
    { from: "rawwriter", to: "raw", kind: "data", label: "lands" },
    { from: "bill", to: "dash", kind: "data", label: "final days" },
    { from: "billing", to: "bill", kind: "data", label: "versions" },
    { from: "dynamo", to: "dash", kind: "data", label: "live" },
    { from: "raw", to: "billing", kind: "data", label: "recount" },
  ],
};

export default topic;
