---
id: snowflake--stream-uses-current-schema
tool: snowflake
claim: "A stream uses the current table schema, and incompatible schema changes between its offset and the advance can make queries fail."
url: https://docs.snowflake.com/en/user-guide/streams-intro
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "Streams use the current table schema. However, since streams may read deleted data to track changes over time, any incompatible schema changes between the offset and the advance can cause query failures."
checked: "https://docs.snowflake.com/en/user-guide/streams-intro"
answers: [F3]
---
