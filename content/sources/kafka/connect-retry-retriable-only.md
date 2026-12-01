---
id: kafka--connect-retry-retriable-only
tool: kafka
claim: "In Kafka Connect 4.4 the error-handling retry loop retries a RetriableException; any other exception is rethrown without a retry."
url: https://github.com/apache/kafka/blob/4.4.0/connect/runtime/src/main/java/org/apache/kafka/connect/runtime/errors/RetryWithToleranceOperator.java
version: "4.4"
fetched: 2026-11-26
quote: "rethrow if any non-retriable exception was thrown by the operation"
answers: []
---
