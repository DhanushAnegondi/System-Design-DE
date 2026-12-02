---
id: kafka--connect-sink-put-retriable
tool: kafka
claim: "A sink task's put may throw RetriableException to have the same call retried; other exceptions stop the task."
url: https://kafka.apache.org/44/javadoc/org/apache/kafka/connect/sink/SinkTask.html
version: "4.4"
fetched: 2026-11-26
quote: "If this operation fails, the SinkTask may throw a RetriableException to indicate that the framework should attempt to retry the same call again. Other exceptions will cause the task to be stopped immediately."
answers: []
---
