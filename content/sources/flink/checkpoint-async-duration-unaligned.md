---
id: flink--checkpoint-async-duration-unaligned
tool: flink
claim: "For unaligned checkpoints, async duration also includes the alignment wait and persisting in-flight data."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/monitoring/checkpoint_monitoring/
version: "2.3"
fetched: 2026-11-29
quote: "For unaligned checkpoints this also includes also the time the subtask had to wait for last of the checkpoint barriers to arrive (alignment duration) and the time it took to persist the in-flight data."
answers: [I3]
---
