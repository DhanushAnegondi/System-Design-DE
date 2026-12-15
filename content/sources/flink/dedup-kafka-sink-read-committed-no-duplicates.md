---
id: flink--dedup-kafka-sink-read-committed-no-duplicates
tool: flink
claim: With the exactly-once Kafka sink, a consumer that reads only committed data sees no duplicates after a restore.
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/connectors/datastream/kafka/
version: "2.3"
fetched: 2026-12-15
quote: "if the consumer reads only committed data (see Kafka consumer config isolation.level), no duplicates will be seen"
answers: [G21]
---
