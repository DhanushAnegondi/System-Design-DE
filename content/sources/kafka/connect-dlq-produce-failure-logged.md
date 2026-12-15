---
id: kafka--connect-dlq-produce-failure-logged
tool: kafka
claim: "In Kafka Connect 4.4, when a write to the dead letter queue fails, the reporter logs the error and counts it; it does not stop the task."
url: https://github.com/apache/kafka/blob/4.4.0/connect/runtime/src/main/java/org/apache/kafka/connect/runtime/errors/DeadLetterQueueReporter.java
version: "4.4"
fetched: 2026-12-14
quote: "Could not produce message to dead letter queue."
answers: []
---
