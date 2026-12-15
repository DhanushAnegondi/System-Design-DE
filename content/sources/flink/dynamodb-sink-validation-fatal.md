---
id: flink--dynamodb-sink-validation-fatal
tool: flink
claim: "In flink-connector-aws 6.0.1 the DynamoDB sink treats a validation error, a missing table and bad credentials as fatal, whatever failOnError says."
url: https://github.com/apache/flink-connector-aws/blob/v6.0.1/flink-connector-aws/flink-connector-dynamodb/src/main/java/org/apache/flink/connector/dynamodb/sink/DynamoDbSinkWriter.java
version: "6.0.1"
fetched: 2026-12-14
quote: "Encountered non-recoverable exception because of DynamoDB request validation"
answers: [F4]
---
