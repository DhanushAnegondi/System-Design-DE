---
id: flink--kafka-source-offsets-not-for-recovery
tool: flink
claim: "The Flink Kafka source does not use committed offsets for recovery; committing them only exposes progress for monitoring."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-11-29
quote: "Kafka source does NOT rely on committed offsets for fault tolerance. Committing offset is only for exposing the progress of consumer and consuming group for monitoring."
answers: [C5]
---
