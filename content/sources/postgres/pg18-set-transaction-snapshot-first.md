---
id: postgres--pg18-set-transaction-snapshot-first
tool: postgres
claim: "SET TRANSACTION SNAPSHOT must run before the transaction's first query, in a REPEATABLE READ or SERIALIZABLE transaction."
url: https://www.postgresql.org/docs/18/sql-set-transaction.html
version: "PostgreSQL 18 documentation"
fetched: 2026-12-14
quote: "can only be executed at the start of a transaction, before the first query or data-modification statement [...] Furthermore, the transaction must already be set to SERIALIZABLE or REPEATABLE READ isolation level"
answers: []
---
