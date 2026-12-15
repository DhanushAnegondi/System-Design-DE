---
id: kafka--connect-retry-timeout-checked-between-attempts
tool: kafka
claim: "In Kafka Connect 4.4 the retry timeout decides whether another attempt may start after a retriable error; it does not interrupt an attempt that is running."
url: https://github.com/apache/kafka/blob/4.4.0/connect/runtime/src/main/java/org/apache/kafka/connect/runtime/errors/RetryWithToleranceOperator.java
version: "4.4"
fetched: 2026-12-14
quote: "Retries are allowed if the operator is still running, and this operation is within the error retry timeout."
answers: [I1]
---
