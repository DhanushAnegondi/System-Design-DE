---
id: snowflake--stream-not-null-column-fails
tool: snowflake
claim: "After a column is made NOT NULL, stream queries can fail on historical rows holding NULL."
url: https://docs.snowflake.com/en/user-guide/streams-intro#limitations
version: "unversioned site (page read 2026-11-30)"
fetched: 2026-11-30
quote: "After adding or modifying a column to be NOT NULL, queries on streams might fail if the stream outputs rows with impermissible NULL values."
checked: "https://docs.snowflake.com/en/user-guide/streams-intro"
answers: [F3]
---
