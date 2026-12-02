---
id: postgres--select-never-sees-uncommitted
tool: postgres
claim: "Under Read Committed, a SELECT without FOR UPDATE/SHARE sees only data committed before the query began, plus its own transaction's earlier updates."
url: https://www.postgresql.org/docs/19/transaction-iso.html#XACT-READ-COMMITTED
version: "19"
fetched: 2026-11-25
quote: "sees only data committed before the query began; it never sees either uncommitted data or changes committed by concurrent transactions during the query's execution."
answers: [PG-03]
---
