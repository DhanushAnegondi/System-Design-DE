---
id: snowflake--has-data-must-consume
tool: snowflake
claim: "When the function returns true and the stream is not consumed by DML, it keeps returning true."
url: https://docs.snowflake.com/en/sql-reference/functions/system_stream_has_data
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "If you don’t consume the stream, this function keeps returning TRUE, and tasks that use this function in their WHEN clause won’t skip execution."
answers: []
---
