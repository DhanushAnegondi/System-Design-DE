---
id: postgres--logical-peek-upto-nchanges
tool: postgres
claim: "With upto_nchanges set, the SQL decoding functions stop once that many rows are produced, checked only at a transaction commit, so whole transactions come back."
url: https://www.postgresql.org/docs/19/functions-admin.html
version: "19"
fetched: 2026-12-15
quote: "If upto_nchanges is non-NULL, decoding will stop when the number of rows produced by decoding exceeds the specified value. Note, however, that the actual number of rows returned may be larger, since this limit is only checked after adding the rows produced when decoding each new transaction commit."
answers: []
---
