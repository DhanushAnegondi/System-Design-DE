// F6 production board. Our design from content/claims/f6.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "feature-stores-point-in-time",
  workflow: [
    { icon: "api", title: "Score each payment" },
    { icon: "flink", title: "Write each feature row" },
    { icon: "dynamodb", title: "Serve the newest row" },
    { icon: "iceberg", title: "Train as of created time" },
  ],
  scale: "A small team with one batch model can skip the online store and the stream job: score in a nightly batch from the offline table, with the same as-of join for training and scoring.",
  endsOnNodes: true,
  tiers: [
    { label: "Scoring", nodes: ["api", "log"] },
    { label: "Checks", nodes: ["check"] },
    { label: "Stream", nodes: ["kafka", "flink"] },
    { label: "Stores", nodes: ["online", "offline"] },
    { label: "Jobs", nodes: ["backfill", "training"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Scoring API", role: "reads one card", job: "Reads the card's row from the online store and turns a row older than the 10-minute TTL into 0. When the newest row is over 2 minutes old it takes the fallback instead. Scores the payment and logs the values it used.", at: [0, 1], cards: ["feast--online-ttl-outside-max-age", "aws--dynamodb-eventual-may-miss-recent-write"] },
    { id: "log", icon: "iceberg", name: "Serving log table", role: "what was served", job: "One row per read: payment, card, time, app version and the values served. Only the scoring API writes it.", at: [0, 2], cards: ["feast--serving-log-metrics"] },
    { id: "kafka", icon: "kafka", name: "Kafka topic payments", role: "keyed by card", job: "Holds each scored payment, with one card's payments in one partition, so they reach the feature job in order.", at: [1, 1], cards: ["kafka--same-key-same-partition"] },
    { id: "flink", icon: "flink", name: "Flink feature job", role: "10-minute count", job: "Keeps each card's payments of the last 10 minutes and writes one row per payment, with its event time: to the online store, then to the offline table with the time that write returned. It is the only live writer of the feature.", at: [2, 1], cards: ["flink--process-function-state-and-timers", "feast--push-model-consistency"] },
    { id: "online", icon: "dynamodb", name: "Online feature store", role: "newest row per card", job: "Holds one item per card. A conditional put lands only if its event time is newer than the stored one, so a replay or a backfill cannot move a card back. A batch write cannot carry the condition.", at: [3, 0], cards: ["feast--online-store-latest-only", "aws--dynamodb-putitem-replaces", "aws--dynamodb-comparator-less-than", "aws--dynamodb-batch-no-conditions"] },
    { id: "offline", icon: "iceberg", name: "Offline feature table", role: "every version", job: "Appends every row, replays included, with its event time and the time it reached the online store. Training and checks read it; a tagged snapshot lets a training set be rebuilt after expiry.", at: [3, 2], cards: ["feast--offline-store-two-uses", "iceberg--time-travel-by-id-branch-tag", "iceberg--expire-keeps-referenced-snapshots"] },
    { id: "check", icon: "alert", name: "Skew and freshness check", role: "alerts only", job: "Joins the serving log to the offline table as of created time and alerts when the share of served values that differ jumps for an app version. Also alerts when rows take longer than 90 seconds to land, or a partition's newest row is over 2 minutes old.", at: [1, 2], cards: ["feast--serving-log-metrics", "feast--freshness-age-from-max-event"] },
    { id: "backfill", icon: "job", name: "Backfill job", role: "new or fixed feature", job: "Writes a new or fixed feature as a new version, offline with created time = event time + 60 s. For a long-lived feature it then loads the newest row per card online, one conditional put each; a 10-minute count needs no load.", at: [4, 0], cards: ["feast--materialize-incremental-latest", "feast--in-process-materialization-memory", "aws--dynamodb-batch-no-conditions"] },
    { id: "training", icon: "job", name: "Training job", role: "as-of join", job: "Joins labelled payments to the offline table: of the rows created by the label's time, the newest by event time, with the TTL. Tags the snapshot it read.", at: [4, 2], cards: ["feast--point-in-time-reproduces-past-state", "feast--filter-by-created-timestamp", "feast--created-timestamp-means-online"] },
  ],
  // The order is part of the drawing: the layout routes arrows in turn.
  edges: [
    { from: "api", to: "kafka", kind: "data" },
    { from: "kafka", to: "flink", kind: "data" },
    { from: "flink", to: "online", kind: "data" },
    { from: "flink", to: "offline", kind: "data" },
    { from: "online", to: "api", kind: "data" },
    { from: "api", to: "log", kind: "data" },
    { from: "offline", to: "training", kind: "data" },
    { from: "offline", to: "backfill", kind: "data" },
    { from: "backfill", to: "online", kind: "data" },
    { from: "log", to: "check", kind: "control" },
    { from: "offline", to: "check", kind: "control" },
  ],
};

export default topic;
