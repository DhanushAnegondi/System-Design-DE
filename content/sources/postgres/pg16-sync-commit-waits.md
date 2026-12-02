---
id: postgres--pg16-sync-commit-waits
tool: postgres
claim: "With synchronous replication a write commit waits until the commit is on disk on primary and standby."
url: https://www.postgresql.org/docs/16/warm-standby.html
version: "PostgreSQL 16 documentation"
fetched: 2026-11-28
quote: 'each commit of a write transaction will wait until confirmation is received that the commit has been written to the write-ahead log on disk of both the primary and standby server.'
answers: [H1]
---
