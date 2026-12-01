---
id: snowflake--stream-select-does-not-advance
tool: snowflake
claim: "Querying a stream does not move its offset; only a DML statement that uses it does."
url: https://docs.snowflake.com/en/user-guide/streams-intro
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "Querying a stream alone does not advance its offset, even within an explicit transaction; the stream contents must be consumed in a DML statement."
answers: []
---
