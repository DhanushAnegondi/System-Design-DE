---
id: postgres--pg16-truncate-not-mvcc-safe
tool: postgres
claim: "After TRUNCATE commits, a transaction with an older snapshot that had not yet accessed the table sees it empty; one that had accessed it holds a lock that blocks the TRUNCATE until it ends."
url: https://www.postgresql.org/docs/16/mvcc-caveats.html
version: "16"
fetched: 2026-11-27
quote: 'after the truncation or rewrite commits, the table will appear empty to concurrent transactions, if they are using a snapshot taken before the DDL command committed. This will only be an issue for a transaction that did not access the table in question before the DDL command started [...] which would block the DDL command until that transaction completes.'
answers: [P01]
---
