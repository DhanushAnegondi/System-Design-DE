---
id: snowflake--append-only-deleted-before-offset
tool: snowflake
claim: "An append-only stream records only the inserts: rows deleted before the offset advances are not returned."
url: https://docs.snowflake.com/en/user-guide/streams-intro
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "if 10 rows are initially inserted into a table, and then 5 of those rows are deleted before advancing the offset for an append-only stream, the stream would only record the 10 inserted rows."
checked: "https://docs.snowflake.com/en/user-guide/streams-intro"
answers: [F3]
---
