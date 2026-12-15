---
id: flink--dynamodb-sink-retries-failed-writes
tool: flink
claim: "In flink-connector-aws 6.0.1 the DynamoDB sink re-queues unprocessed items, and with failOnError false also a failed request whose error is not fatal, and counts them as send errors."
url: https://github.com/apache/flink-connector-aws/blob/v6.0.1/flink-connector-aws/flink-connector-dynamodb/src/main/java/org/apache/flink/connector/dynamodb/sink/DynamoDbSinkWriter.java
version: "6.0.1"
fetched: 2026-12-14
quote: "DynamoDB Sink failed to persist and will retry {} entries."
answers: [F4]
---
