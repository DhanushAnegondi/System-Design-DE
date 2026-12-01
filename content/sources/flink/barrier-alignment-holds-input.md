---
id: flink--barrier-alignment-holds-input
tool: flink
claim: "With aligned checkpoints an input that delivered its barrier waits for the others."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/concepts/stateful-stream-processing/
version: "2.3"
fetched: 2026-11-29
quote: "it cannot process any further records from that stream until it has received the barrier n from the other inputs as well."
answers: [C5]
---
