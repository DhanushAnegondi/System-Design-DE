---
id: flink--kafka-sink-at-least-once
tool: flink
claim: "AT_LEAST_ONCE loses nothing to broker issues but may duplicate on a Flink restart."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-11-29
quote: "No messages will be lost in case of any issue with the Kafka brokers but messages may be duplicated when Flink restarts because Flink reprocesses old input records."
answers: [C5]
---
