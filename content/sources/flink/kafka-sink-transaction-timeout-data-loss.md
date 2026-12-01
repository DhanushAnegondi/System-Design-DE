---
id: flink--kafka-sink-transaction-timeout-data-loss
tool: flink
claim: "Set the producer transaction timeout well above checkpoint plus restart duration, or data can be lost."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-11-29
quote: "maximum checkpoint duration + maximum restart duration or data loss may happen when Kafka expires an uncommitted transaction."
answers: [C5]
---
