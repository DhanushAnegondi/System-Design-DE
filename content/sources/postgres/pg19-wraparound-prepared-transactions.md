---
id: postgres--pg19-wraparound-prepared-transactions
tool: postgres
claim: "Old prepared transactions should be resolved first."
url: https://www.postgresql.org/docs/19/routine-vacuuming.html
version: "19"
fetched: 2026-11-29
quote: "Resolve old prepared transactions. You can find these by checking pg_prepared_xacts for rows where age(transactionid) is large."
answers: []
---
