---
id: snowflake--merge-insert-source-duplicates
tool: snowflake
claim: "A MERGE that inserts unmatched rows inserts every duplicate in the source."
url: https://docs.snowflake.com/en/sql-reference/sql/merge
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "if there are no matching rows in the target, and if the source contains duplicate values, then the target gets one copy of the row for each copy in the source."
answers: []
---
