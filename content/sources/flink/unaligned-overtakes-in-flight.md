---
id: flink--unaligned-overtakes-in-flight
tool: flink
claim: "Unaligned checkpoints save in-flight data so barriers can overtake it."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/ops/state/checkpointing_under_backpressure/
version: "2.3"
fetched: 2026-11-29
quote: "contain in-flight data (i.e., data stored in buffers) as part of the checkpoint state, allowing checkpoint barriers to overtake these buffers."
answers: [C5]
---
