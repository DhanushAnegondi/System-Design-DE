---
id: postgres--pg16-repeatable-read-snapshot-first-statement
tool: postgres
claim: "A Repeatable Read transaction takes its snapshot when its first statement starts."
url: https://www.postgresql.org/docs/16/transaction-iso.html#XACT-REPEATABLE-READ
version: "16"
fetched: 2026-11-28
quote: "a query in a repeatable read transaction sees a snapshot as of the start of the first non-transaction-control statement in the transaction, not as of the start of the current statement within the transaction."
answers: [P22]
---
