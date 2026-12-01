---
id: postgres--pg19-read-committed-for-update-recheck
tool: postgres
claim: "At Read Committed a waiting SELECT FOR UPDATE locks and returns the updated row version after rechecking its condition."
url: https://www.postgresql.org/docs/19/transaction-iso.html
version: "19"
fetched: 2026-11-29
quote: "In the case of SELECT FOR UPDATE and SELECT FOR SHARE, this means it is the updated version of the row that is locked and returned to the client."
answers: []
---
