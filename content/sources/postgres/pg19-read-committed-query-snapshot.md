---
id: postgres--pg19-read-committed-query-snapshot
tool: postgres
claim: "At Read Committed a plain SELECT sees only data committed before the query began."
url: https://www.postgresql.org/docs/19/transaction-iso.html
version: "19"
fetched: 2026-11-29
quote: "sees only data committed before the query began; it never sees either uncommitted data or changes committed by concurrent transactions during the query's execution."
answers: []
---
