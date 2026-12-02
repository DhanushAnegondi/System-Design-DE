---
id: postgres--watermark-late-commit-not-stated
tool: postgres
claim: "The PostgreSQL docs do not say, on the transaction isolation or current date/time pages checked, whether a row can commit with an updated_at earlier than a watermark already read."
url: https://www.postgresql.org/docs/19/transaction-iso.html#XACT-READ-COMMITTED
version: "19"
fetched: 2026-11-25
quote: null
checked: https://www.postgresql.org/docs/19/transaction-iso.html#XACT-READ-COMMITTED
answers: [PG-04]
---
