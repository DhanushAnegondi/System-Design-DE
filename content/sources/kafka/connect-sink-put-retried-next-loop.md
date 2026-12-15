---
id: kafka--connect-sink-put-retried-next-loop
tool: kafka
claim: "In Kafka Connect 4.4, when a sink task's put throws RetriableException, the worker pauses the partitions and processes the same batch again on the next loop, with no limit from the errors.* retry settings."
url: https://github.com/apache/kafka/blob/4.4.0/connect/runtime/src/main/java/org/apache/kafka/connect/runtime/WorkerSinkTask.java
version: "4.4"
fetched: 2026-12-14
quote: "Let this exit normally, the batch will be reprocessed on the next loop."
answers: []
---
