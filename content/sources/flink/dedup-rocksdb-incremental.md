---
id: flink--dedup-rocksdb-incremental
tool: flink
claim: Incremental RocksDB checkpoints upload only the changes, and have to be enabled by hand.
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/state/state_backends/#incremental-checkpoints
version: "2.3"
fetched: 2026-12-15
quote: "incremental checkpoints only record the changes that happened since the latest completed checkpoint. ... we encourage the use of incremental checkpoints for large state, you need to enable this feature manually"
answers: [G21]
---
