---
id: iceberg--glue-old-sdk-in-memory-lock
tool: iceberg
claim: "With an AWS SDK below 2.17.131 the Iceberg Glue catalog uses only an in-memory lock."
url: https://iceberg.apache.org/docs/latest/aws/#glue-catalog
version: "latest"
fetched: 2026-11-29
quote: "If the AWS SDK version is below 2.17.131, only in-memory lock is used. To ensure atomic transaction, you need to set up a DynamoDb Lock Manager."
answers: []
---
