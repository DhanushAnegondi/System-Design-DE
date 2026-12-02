---
id: snowflake--stream-explicit-transaction-same-records
tool: snowflake
claim: "Several statements read the same stream records when they are inside one explicit transaction, which locks the stream."
url: https://docs.snowflake.com/en/user-guide/streams-intro
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "To ensure multiple statements access the same change records in the stream, surround them with an explicit transaction statement (BEGIN .. COMMIT). This locks the stream."
answers: []
---
