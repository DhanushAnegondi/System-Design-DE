---
id: flink--kafka-sink-default-transaction-timeout
tool: flink
claim: "Flink's KafkaSink builder sets the producer's transaction.timeout.ms to 1 hour unless the user overrides it."
url: https://github.com/apache/flink-connector-kafka/blob/main/flink-connector-kafka/src/main/java/org/apache/flink/connector/kafka/sink/KafkaSinkBuilder.java
version: "main"
fetched: 2026-12-14
quote: "DEFAULT_KAFKA_TRANSACTION_TIMEOUT = Duration.ofHours(1); [...] ProducerConfig.TRANSACTION_TIMEOUT_CONFIG, (int) DEFAULT_KAFKA_TRANSACTION_TIMEOUT.toMillis());"
answers: [C5]
---
