---
id: postgres--pg16-repeatable-read-first-statement
tool: postgres
claim: "In PostgreSQL 16 Repeatable Read, the transaction snapshot is fixed at the start of the first non-transaction-control statement, not BEGIN."
url: https://www.postgresql.org/docs/16/transaction-iso.html#XACT-REPEATABLE-READ
version: "16"
fetched: 2026-12-14
quote: "a query in a repeatable read transaction sees a snapshot as of the start of the first non-transaction-control statement in the transaction, not as of the start of the current statement within the transaction."
answers: [P10]
---
