---
id: snowflake--procedure-unhandled-error-rollback
tool: snowflake
claim: "If a procedure never completes because of an unhandled exception, its open transaction is rolled back."
url: https://docs.snowflake.com/en/sql-reference/transactions
version: "unversioned site (Snowflake Documentation)"
fetched: 2026-11-27
quote: "If the exception is not handled, the stored procedure never completes, and the COMMIT is never executed, so the open transaction is implicitly rolled back."
answers: []
---
