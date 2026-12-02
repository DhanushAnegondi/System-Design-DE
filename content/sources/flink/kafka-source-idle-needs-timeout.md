---
id: flink--kafka-source-idle-needs-timeout
tool: flink
claim: "The Flink Kafka source does not go idle by itself when its parallelism is higher than the number of partitions; lower the parallelism or add an idle timeout to the watermark strategy."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-11-29
quote: "The Kafka Source does not go automatically in an idle state if the parallelism is higher than the number of partitions. You will either need to lower the parallelism or add an idle timeout to the watermark strategy."
answers: [D7]
---
