---
id: flink--kafka-sink-none-no-guarantee
tool: flink
claim: "With NONE, messages may be lost on broker trouble and duplicated on a Flink failure."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-11-29
quote: "DeliveryGuarantee.NONE does not provide any guarantees: messages may be lost in case of issues on the Kafka broker and messages may be duplicated in case of a Flink failure."
answers: [C5]
---
