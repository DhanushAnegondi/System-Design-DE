---
id: snowflake--create-or-replace-atomic
tool: snowflake
claim: "CREATE OR REPLACE is atomic; concurrent queries use the old or the new table."
url: https://docs.snowflake.com/en/sql-reference/sql/create-table
version: "latest"
fetched: 2026-11-30
quote: "CREATE OR REPLACE <object> statements are atomic. That is, when an object is replaced, the old object is deleted and the new object is created in a single transaction. This means that any queries concurrent with the CREATE OR REPLACE TABLE operation use either the old or new table version."
answers: []
---
