---
id: iceberg--flink-commit-can-fail
tool: iceberg
claim: "The Flink sink commits after a successful checkpoint, but the Iceberg commit can fail or not be attempted while checkpoints succeed."
url: "https://iceberg.apache.org/docs/latest/flink-writes/#metrics"
version: "latest (1.12.0)"
fetched: 2026-11-26
quote: "Iceberg commit happened after successful Flink checkpoint in the notifyCheckpointComplete callback. It could happen that Iceberg commits failed (for whatever reason), while Flink checkpoints succeeding. It could also happen that notifyCheckpointComplete wasn't triggered"
answers: []
---
