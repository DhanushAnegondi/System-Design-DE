---
id: postgres--pg19-truncate-not-mvcc-safe
tool: postgres
claim: "TRUNCATE and some table rewrites are not MVCC-safe."
url: https://www.postgresql.org/docs/19/mvcc-caveats.html
version: "19"
fetched: 2026-11-29
quote: "the table will appear empty to concurrent transactions, if they are using a snapshot taken before the command committed."
answers: []
---
