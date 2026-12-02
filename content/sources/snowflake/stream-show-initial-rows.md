---
id: snowflake--stream-show-initial-rows
tool: snowflake
claim: "With SHOW_INITIAL_ROWS = TRUE, the first time a stream is consumed it returns only the rows that existed when it was created; subsequently it returns DML changes."
url: https://docs.snowflake.com/en/sql-reference/sql/create-stream
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "Specifies the records to return the first time the stream is consumed. [...] The stream returns only the rows that existed in the source object at the moment when the stream was created. The METADATA$ISUPDATE column shows a FALSE value in these rows. Subsequently, the stream returns any DML changes"
answers: []
---
