---
id: postgres--pg16-repeatable-read-one-snapshot
tool: postgres
claim: "In a Repeatable Read transaction, successive SELECT commands see the same data."
url: https://www.postgresql.org/docs/16/transaction-iso.html#XACT-REPEATABLE-READ
version: "16"
fetched: 2026-11-27
quote: "successive SELECT commands within a single transaction see the same data, i.e., they do not see changes made by other transactions that committed after their own transaction started."
answers: [P01]
---
