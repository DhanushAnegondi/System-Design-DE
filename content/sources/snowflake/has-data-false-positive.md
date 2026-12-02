---
id: snowflake--has-data-false-positive
tool: snowflake
claim: "The function avoids false negatives but may return true for a stream with no records."
url: https://docs.snowflake.com/en/sql-reference/functions/system_stream_has_data
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "the function is not guaranteed to avoid false positives (i.e. returning a true value when the stream contains no change data)."
answers: []
---
