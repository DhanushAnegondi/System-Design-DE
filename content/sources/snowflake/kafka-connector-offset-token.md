---
id: snowflake--kafka-connector-offset-token
tool: snowflake
claim: "The Kafka connector uses the partition offset as the offset token and, on restart, resumes at the record after the last committed one."
url: "https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-channels"
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-29
quote: "The Kafka connector stores the Kafka partition offset as the offset token [...] retrieves the last committed offset, and resets the Kafka read cursor to the next record"
answers: []
---
