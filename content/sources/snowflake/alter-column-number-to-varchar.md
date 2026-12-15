---
id: snowflake--alter-column-number-to-varchar
tool: snowflake
claim: "ALTER COLUMN SET DATA TYPE cannot change a NUMBER(38,0) column to VARCHAR; add a new column, fill it, then drop the old one and rename."
url: https://docs.snowflake.com/en/sql-reference/sql/alter-table-column
version: "unversioned site (page read 2026-12-14)"
fetched: 2026-12-14
quote: "SET DATA TYPE can increase the length of a text column, but it can't change a NUMBER(38,0) column to VARCHAR(250). To make that change, add a column with the new type, populate it"
answers: [F3]
---
