---
id: snowflake--transaction-failed-statement-stays-open
tool: snowflake
claim: "A failed DML statement is rolled back but its transaction stays active and can still be committed."
url: https://docs.snowflake.com/en/sql-reference/transactions
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "When a DML statement or CALL statement in a transaction fails, the changes made by that failed statement are rolled back. However, the transaction stays active until the entire transaction is committed or rolled back."
answers: []
---
