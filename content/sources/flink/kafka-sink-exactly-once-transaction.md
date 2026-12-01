---
id: flink--kafka-sink-exactly-once-transaction
tool: flink
claim: "EXACTLY_ONCE writes in a Kafka transaction committed on a checkpoint; consumers must read only committed data."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-11-29
quote: "the KafkaSink will write all messages in a Kafka transaction that will be committed to Kafka on a checkpoint. Thus, if the consumer reads only committed data"
answers: [C5]
---
